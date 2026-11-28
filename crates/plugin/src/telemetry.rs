//! SCS telemetry → [`westplay_shared::Telemetry`] in the bridge.
//!
//! Channel callbacks update a local snapshot; at the end of every game frame the snapshot is published to
//! the shared memory. The truck's identity comes from the "truck" configuration event and is published
//! when it changes. All SDK callbacks arrive on the game's main thread.

use std::ffi::{CStr, CString, c_char, c_void};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use westplay_shared::{FixedStr, JobInfo, MAX_WHEEL_POSITIONS, Telemetry, TrailerInfo, TruckInfo};

use crate::scs::{
    ChannelCallback, ConfigurationEvent, EventCallback, SCS_RESULT_OK, SCS_TELEMETRY_CHANNEL_FLAG_NO_VALUE,
    SCS_TELEMETRY_EVENT_CONFIGURATION, SCS_TELEMETRY_EVENT_FRAME_END, SCS_TELEMETRY_EVENT_PAUSED,
    SCS_TELEMETRY_EVENT_STARTED, SCS_U32_NIL, SCS_VALUE_TYPE_BOOL, SCS_VALUE_TYPE_DPLACEMENT, SCS_VALUE_TYPE_FLOAT,
    SCS_VALUE_TYPE_FPLACEMENT, SCS_VALUE_TYPE_S32, SCS_VALUE_TYPE_U32, ScsValue, TelemetryInitParamsV100,
};
use crate::{bridge, log};

/// Whether the game is paused (its menu, its map: they take the mouse), as its events last said; paused until
/// it says it runs.
static PAUSED: AtomicBool = AtomicBool::new(true);

/// Whether the game is paused (any thread).
pub fn paused() -> bool {
    PAUSED.load(Ordering::Acquire)
}

static SNAPSHOT: Mutex<Telemetry> = Mutex::new(Telemetry {
    x: 0.0,
    y: 0.0,
    z: 0.0,
    heading: 0.0,
    pitch: 0.0,
    roll: 0.0,
    speed: 0.0,
    engine_rpm: 0.0,
    gear: 0,
    displayed_gear: 0,
    cruise_control_speed: 0.0,
    fuel: 0.0,
    fuel_range: 0.0,
    navigation_distance: 0.0,
    navigation_time: 0.0,
    navigation_speed_limit: 0.0,
    game_time: 0,
    local_scale: 0.0,
    dashboard_backlight: 0.0,
    electric_enabled: false,
    engine_enabled: false,
    parking_brake: false,
    low_beam: false,
    high_beam: false,
    left_blinker: false,
    right_blinker: false,
    paused: true,
    head_x: 0.0,
    head_y: 0.0,
    head_z: 0.0,
    head_heading: 0.0,
    head_pitch: 0.0,
    camera_known: false,
    camera_x: 0.0,
    camera_y: 0.0,
    camera_z: 0.0,
    cabin_x: 0.0,
    cabin_y: 0.0,
    cabin_z: 0.0,
    steering: 0.0,
    multiplayer_time_offset: 0,
    coolant_temperature: 0.0,
    oil_temperature: 0.0,
    brake_air_pressure: 0.0,
    brake_temperature: 0.0,
    wear_engine: 0.0,
    wear_wheels: 0.0,
    wear_transmission: 0.0,
    wear_cabin: 0.0,
    wear_chassis: 0.0,
    oil_pressure: 0.0,
    battery_voltage: 0.0,
    adblue: 0.0,
    adblue_warning: false,
    fuel_average: 0.0,
    odometer: 0.0,
    retarder_level: 0,
    trailer_attached: false,
    trailer_wear_wheels: 0.0,
    battery_warning: false,
    oil_pressure_warning: false,
    brake_air_warning: false,
    fuel_warning: false,
    rest_stop: -1,
    mandatory_break: -1,
    parking_light: false,
    beacon: false,
    wipers: false,
    trailer_wear_body: 0.0,
    trailer_wear_chassis: 0.0,
    hazard: false,
    trailer_pose_known: false,
    trailer_x: 0.0,
    trailer_z: 0.0,
    trailer_heading: 0.0,
});

/// Where the driver's head is by default in the truck's cab (the "truck" configuration's `head.position`).
/// The snapshot holds the head's offset from it (the `truck.head.offset` channel); they're added together as
/// the snapshot is published.
static HEAD_DEFAULT: Mutex<[f32; 3]> = Mutex::new([0.0; 3]);

/// Where the cab turns in the truck (the "truck" configuration's `cabin.position`), published with every
/// snapshot.
static CABIN: Mutex<[f32; 3]> = Mutex::new([0.0; 3]);

#[derive(Clone, Copy)]
enum Field {
    Placement,
    Speed,
    EngineRpm,
    Gear,
    DisplayedGear,
    CruiseControl,
    Fuel,
    FuelRange,
    NavigationDistance,
    NavigationTime,
    NavigationSpeedLimit,
    GameTime,
    LocalScale,
    DashboardBacklight,
    ElectricEnabled,
    EngineEnabled,
    ParkingBrake,
    LowBeam,
    HighBeam,
    LeftBlinker,
    RightBlinker,
    HeadOffset,
    Steering,
    MultiplayerTimeOffset,
    CoolantTemperature,
    OilTemperature,
    BrakeAirPressure,
    BrakeTemperature,
    WearEngine,
    WearWheels,
    WearTransmission,
    WearCabin,
    WearChassis,
    OilPressure,
    BatteryVoltage,
    Adblue,
    AdblueWarning,
    FuelAverage,
    Odometer,
    RetarderLevel,
    TrailerAttached,
    TrailerWearWheels,
    BatteryWarning,
    OilPressureWarning,
    BrakeAirWarning,
    FuelWarning,
    RestStop,
    MandatoryBreak,
    ParkingLight,
    Beacon,
    Wipers,
    Hazard,
    TrailerWearBody,
    TrailerWearChassis,
    TrailerPlacement,
}

#[cfg(test)]
impl Field {
    /// Every variant, for the registration test below: a field the channel table forgets would simply stop
    /// updating, with nothing in the log to say so.
    const ALL: &'static [Field] = &[
        Field::Placement,
        Field::Speed,
        Field::EngineRpm,
        Field::Gear,
        Field::DisplayedGear,
        Field::CruiseControl,
        Field::Fuel,
        Field::FuelRange,
        Field::NavigationDistance,
        Field::NavigationTime,
        Field::NavigationSpeedLimit,
        Field::GameTime,
        Field::LocalScale,
        Field::DashboardBacklight,
        Field::ElectricEnabled,
        Field::EngineEnabled,
        Field::ParkingBrake,
        Field::LowBeam,
        Field::HighBeam,
        Field::LeftBlinker,
        Field::RightBlinker,
        Field::HeadOffset,
        Field::Steering,
        Field::MultiplayerTimeOffset,
        Field::CoolantTemperature,
        Field::OilTemperature,
        Field::BrakeAirPressure,
        Field::BrakeTemperature,
        Field::WearEngine,
        Field::WearWheels,
        Field::WearTransmission,
        Field::WearCabin,
        Field::WearChassis,
        Field::OilPressure,
        Field::BatteryVoltage,
        Field::Adblue,
        Field::AdblueWarning,
        Field::FuelAverage,
        Field::Odometer,
        Field::RetarderLevel,
        Field::TrailerAttached,
        Field::TrailerWearWheels,
        Field::BatteryWarning,
        Field::OilPressureWarning,
        Field::BrakeAirWarning,
        Field::FuelWarning,
        Field::RestStop,
        Field::MandatoryBreak,
        Field::ParkingLight,
        Field::Beacon,
        Field::Wipers,
        Field::Hazard,
        Field::TrailerWearBody,
        Field::TrailerWearChassis,
        Field::TrailerPlacement,
    ];
}

const CHANNELS: &[(&str, u32, Field)] = &[
    ("truck.world.placement", SCS_VALUE_TYPE_DPLACEMENT, Field::Placement),
    ("truck.speed", SCS_VALUE_TYPE_FLOAT, Field::Speed),
    ("truck.engine.rpm", SCS_VALUE_TYPE_FLOAT, Field::EngineRpm),
    ("truck.engine.gear", SCS_VALUE_TYPE_S32, Field::Gear),
    ("truck.displayed.gear", SCS_VALUE_TYPE_S32, Field::DisplayedGear),
    ("truck.cruise_control", SCS_VALUE_TYPE_FLOAT, Field::CruiseControl),
    ("truck.fuel.amount", SCS_VALUE_TYPE_FLOAT, Field::Fuel),
    ("truck.fuel.range", SCS_VALUE_TYPE_FLOAT, Field::FuelRange),
    ("truck.navigation.distance", SCS_VALUE_TYPE_FLOAT, Field::NavigationDistance),
    ("truck.navigation.time", SCS_VALUE_TYPE_FLOAT, Field::NavigationTime),
    ("truck.navigation.speed.limit", SCS_VALUE_TYPE_FLOAT, Field::NavigationSpeedLimit),
    ("game.time", SCS_VALUE_TYPE_U32, Field::GameTime),
    ("local.scale", SCS_VALUE_TYPE_FLOAT, Field::LocalScale),
    ("truck.dashboard.backlight", SCS_VALUE_TYPE_FLOAT, Field::DashboardBacklight),
    ("truck.electric.enabled", SCS_VALUE_TYPE_BOOL, Field::ElectricEnabled),
    ("truck.engine.enabled", SCS_VALUE_TYPE_BOOL, Field::EngineEnabled),
    ("truck.brake.parking", SCS_VALUE_TYPE_BOOL, Field::ParkingBrake),
    ("truck.light.beam.low", SCS_VALUE_TYPE_BOOL, Field::LowBeam),
    ("truck.light.beam.high", SCS_VALUE_TYPE_BOOL, Field::HighBeam),
    ("truck.light.lblinker", SCS_VALUE_TYPE_BOOL, Field::LeftBlinker),
    ("truck.light.rblinker", SCS_VALUE_TYPE_BOOL, Field::RightBlinker),
    ("truck.head.offset", SCS_VALUE_TYPE_FPLACEMENT, Field::HeadOffset),
    ("truck.effective.steering", SCS_VALUE_TYPE_FLOAT, Field::Steering),
    ("multiplayer.time.offset", SCS_VALUE_TYPE_S32, Field::MultiplayerTimeOffset),
    ("truck.water.temperature", SCS_VALUE_TYPE_FLOAT, Field::CoolantTemperature),
    ("truck.oil.temperature", SCS_VALUE_TYPE_FLOAT, Field::OilTemperature),
    ("truck.brake.air.pressure", SCS_VALUE_TYPE_FLOAT, Field::BrakeAirPressure),
    ("truck.brake.temperature", SCS_VALUE_TYPE_FLOAT, Field::BrakeTemperature),
    ("truck.wear.engine", SCS_VALUE_TYPE_FLOAT, Field::WearEngine),
    ("truck.wear.wheels", SCS_VALUE_TYPE_FLOAT, Field::WearWheels),
    ("truck.wear.transmission", SCS_VALUE_TYPE_FLOAT, Field::WearTransmission),
    ("truck.wear.cabin", SCS_VALUE_TYPE_FLOAT, Field::WearCabin),
    ("truck.wear.chassis", SCS_VALUE_TYPE_FLOAT, Field::WearChassis),
    ("truck.oil.pressure", SCS_VALUE_TYPE_FLOAT, Field::OilPressure),
    ("truck.battery.voltage", SCS_VALUE_TYPE_FLOAT, Field::BatteryVoltage),
    ("truck.adblue", SCS_VALUE_TYPE_FLOAT, Field::Adblue),
    ("truck.adblue.warning", SCS_VALUE_TYPE_BOOL, Field::AdblueWarning),
    ("truck.fuel.consumption.average", SCS_VALUE_TYPE_FLOAT, Field::FuelAverage),
    ("truck.odometer", SCS_VALUE_TYPE_FLOAT, Field::Odometer),
    ("truck.brake.retarder", SCS_VALUE_TYPE_U32, Field::RetarderLevel),
    ("trailer.connected", SCS_VALUE_TYPE_BOOL, Field::TrailerAttached),
    ("trailer.wear.wheels", SCS_VALUE_TYPE_FLOAT, Field::TrailerWearWheels),
    ("truck.battery.voltage.warning", SCS_VALUE_TYPE_BOOL, Field::BatteryWarning),
    ("truck.oil.pressure.warning", SCS_VALUE_TYPE_BOOL, Field::OilPressureWarning),
    ("truck.brake.air.pressure.warning", SCS_VALUE_TYPE_BOOL, Field::BrakeAirWarning),
    ("truck.fuel.warning", SCS_VALUE_TYPE_BOOL, Field::FuelWarning),
    ("rest.stop", SCS_VALUE_TYPE_S32, Field::RestStop),
    ("mandatory.break", SCS_VALUE_TYPE_S32, Field::MandatoryBreak),
    ("truck.light.parking", SCS_VALUE_TYPE_BOOL, Field::ParkingLight),
    ("truck.light.beacon", SCS_VALUE_TYPE_BOOL, Field::Beacon),
    ("truck.wipers", SCS_VALUE_TYPE_BOOL, Field::Wipers),
    ("truck.hazard.warning", SCS_VALUE_TYPE_BOOL, Field::Hazard),
    ("trailer.wear.body", SCS_VALUE_TYPE_FLOAT, Field::TrailerWearBody),
    ("trailer.wear.chassis", SCS_VALUE_TYPE_FLOAT, Field::TrailerWearChassis),
    ("trailer.0.world.placement", SCS_VALUE_TYPE_DPLACEMENT, Field::TrailerPlacement),
];

/// Registers the telemetry channels and events. Called from `scs_telemetry_init`.
///
/// # Safety
/// During `scs_telemetry_init`, with the parameters the game passed it.
pub unsafe fn register(params: &TelemetryInitParamsV100) {
    // SAFETY: the game's two registration functions, with the SDK's signatures (`EventRegisterFn`,
    // `ChannelRegisterFn`); the callbacks are ours, of the signatures the SDK calls, and the channel names are
    // copied by the SDK as they're registered.
    unsafe {
        let register_event: EventRegisterFn = std::mem::transmute(params.register_for_event);
        for event in [
            SCS_TELEMETRY_EVENT_FRAME_END,
            SCS_TELEMETRY_EVENT_PAUSED,
            SCS_TELEMETRY_EVENT_STARTED,
            SCS_TELEMETRY_EVENT_CONFIGURATION,
        ] {
            let result = register_event(event, on_event, std::ptr::null_mut());
            if result != SCS_RESULT_OK {
                log!("telemetry: event {event} registration failed ({result})");
            }
        }

        let register_channel: ChannelRegisterFn = std::mem::transmute(params.register_for_channel);
        let mut registered = 0;
        for (index, &(name, value_type, _)) in CHANNELS.iter().enumerate() {
            let Ok(c_name) = CString::new(name) else { continue };
            // The SDK copies the name during registration. `NO_VALUE` matters: without it the SDK simply stops
            // calling a channel that loses its value (a trailer detached, a truck gone), leaving the last one in
            // the snapshot forever; with it the callback gets the null that resets the field.
            let result = register_channel(
                c_name.as_ptr(),
                SCS_U32_NIL,
                value_type,
                SCS_TELEMETRY_CHANNEL_FLAG_NO_VALUE,
                on_channel,
                index as *mut c_void,
            );
            if result == SCS_RESULT_OK {
                registered += 1;
            } else {
                log!("telemetry: channel {name} registration failed ({result})");
            }
        }
        log!("telemetry: {registered}/{} channels registered", CHANNELS.len());
    }
}

type EventRegisterFn = unsafe extern "system" fn(u32, EventCallback, *mut c_void) -> i32;
type ChannelRegisterFn = unsafe extern "system" fn(*const c_char, u32, u32, u32, ChannelCallback, *mut c_void) -> i32;

/// # Safety
/// Called by the game, as the SDK says: on its main thread, `info` the event's (or null), alive through
/// the call.
unsafe extern "system" fn on_event(event: u32, info: *const c_void, _context: *mut c_void) {
    // SAFETY: as the SDK calls it (below), so `on_game_event` is called.
    unsafe {
        crate::hooks::contained("a telemetry event", (), || on_game_event(event, info));
    }
}

/// # Safety
/// As [`on_event`].
unsafe fn on_game_event(event: u32, info: *const c_void) {
    // SAFETY: a configuration event's `info` is the SDK's `ConfigurationEvent`, alive through the call; the
    // navigator is served on the game's main thread, where this is (`serve`'s contract).
    unsafe {
        if event == SCS_TELEMETRY_EVENT_CONFIGURATION {
            if let Some(configuration) = (info as *const ConfigurationEvent).as_ref() {
                on_configuration(configuration);
            }
            return;
        }
        let mut snapshot = SNAPSHOT.lock().unwrap_or_else(|e| e.into_inner());
        match event {
            // Logged as they come: the screen's use and the music stop and go on with them.
            SCS_TELEMETRY_EVENT_PAUSED => {
                if !snapshot.paused {
                    log!("the game paused");
                }
                snapshot.paused = true;
                PAUSED.store(true, Ordering::Release);
            }
            SCS_TELEMETRY_EVENT_STARTED => {
                if snapshot.paused {
                    log!("the game runs again");
                }
                snapshot.paused = false;
                PAUSED.store(false, Ordering::Release);
            }
            SCS_TELEMETRY_EVENT_FRAME_END => {
                if let Some(bridge) = bridge::get() {
                    let [x, y, z] = *HEAD_DEFAULT.lock().unwrap_or_else(|e| e.into_inner());
                    let [cabin_x, cabin_y, cabin_z] = *CABIN.lock().unwrap_or_else(|e| e.into_inner());
                    let camera = crate::camera::position();
                    let [camera_x, camera_y, camera_z] = camera.unwrap_or_default();
                    let published = Telemetry {
                        head_x: snapshot.head_x + x,
                        head_y: snapshot.head_y + y,
                        head_z: snapshot.head_z + z,
                        camera_known: camera.is_some(),
                        camera_x,
                        camera_y,
                        camera_z,
                        cabin_x,
                        cabin_y,
                        cabin_z,
                        ..*snapshot
                    };
                    bridge.plugin.telemetry.write(&published);
                }
                let (speed, paused) = (snapshot.speed, snapshot.paused);
                drop(snapshot);
                // Whether the player's keys type into WestPlay's field: they stop the moment the truck moves.
                crate::typing::update(speed, paused);
                // The end of a frame is on the game's main thread, where its navigator may be changed.
                crate::navigation::serve();
            }
            _ => {}
        }
    }
}

/// Publishes what the game (re)configures: the truck's identity and the player's job. An empty attribute set
/// means the player has none right now.
///
/// # Safety
/// `configuration` is the game's, alive through the call (an event's `info`).
unsafe fn on_configuration(configuration: &ConfigurationEvent) {
    // SAFETY: the SDK's strings, nul-terminated and alive through the call; checked for none first.
    unsafe {
        if configuration.id.is_null() {
            return;
        }
        match CStr::from_ptr(configuration.id).to_bytes() {
            b"truck" => on_truck(configuration),
            b"job" => on_job(configuration),
            // The game names the first trailer's configuration both ways (the static one is the chain's).
            b"trailer" | b"trailer.0" => on_trailer(configuration),
            _ => {}
        }
    }
}

/// # Safety
/// As [`on_configuration`].
unsafe fn on_truck(configuration: &ConfigurationEvent) {
    // SAFETY: the attributes' names are the SDK's strings, nul-terminated and alive through the call.
    unsafe {
        let mut truck = TruckInfo::default();
        let mut head = [0.0; 3];
        let mut cabin = [0.0; 3];
        for attribute in configuration.attributes() {
            match CStr::from_ptr(attribute.name).to_bytes() {
                b"head.position" => {
                    head = attribute.value.fvector().unwrap_or_default();
                    continue;
                }
                b"cabin.position" => {
                    cabin = attribute.value.fvector().unwrap_or_default();
                    continue;
                }
                // The tank, so the cab can show how full it is rather than only how many litres are left.
                b"fuel.capacity" => {
                    truck.fuel_capacity = attribute.value.float();
                    continue;
                }
                b"fuel.warning.factor" => {
                    truck.fuel_warning_factor = attribute.value.float();
                    continue;
                }
                // How many steps the retarder has: its level's range (0 without one).
                b"retarder.steps" => {
                    truck.retarder_steps = attribute.value.u32();
                    continue;
                }
                b"wheels.count" => {
                    truck.wheel_count = attribute.value.u32().min(MAX_WHEEL_POSITIONS as u32);
                    continue;
                }
                b"wheel.position" => {
                    if let (Some(position), Some(slot)) =
                        (attribute.value.fvector(), truck.wheel_positions.get_mut(attribute.index as usize))
                    {
                        if position.iter().all(|coordinate| coordinate.is_finite()) {
                            *slot = position;
                        }
                    }
                    continue;
                }
                _ => {}
            }
            let Some(value) = attribute.value.string() else { continue };
            match CStr::from_ptr(attribute.name).to_bytes() {
                b"brand_id" => truck.brand_id = FixedStr::new(&value),
                b"brand" => truck.brand = FixedStr::new(&value),
                b"id" => truck.id = FixedStr::new(&value),
                b"name" => truck.name = FixedStr::new(&value),
                b"license.plate" => truck.plate = FixedStr::new(&value),
                b"license.plate.country.id" => truck.plate_country = FixedStr::new(&value),
                _ => {}
            }
        }
        truck.head = head;
        log!(
            "truck: {} {} ({}, {}), plate {:?} ({}), head at {head:?}, cab turning at {cabin:?}",
            truck.brand.as_str(),
            truck.name.as_str(),
            truck.brand_id.as_str(),
            truck.id.as_str(),
            truck.plate.as_str(),
            truck.plate_country.as_str()
        );
        *HEAD_DEFAULT.lock().unwrap_or_else(|e| e.into_inner()) = head;
        *CABIN.lock().unwrap_or_else(|e| e.into_inner()) = cabin;
        if let Some(bridge) = bridge::get() {
            bridge.plugin.truck.write(&truck);
        }
        crate::screens::truck_changed(truck.id.as_str());
    }
}

/// # Safety
/// As [`on_configuration`].
unsafe fn on_job(configuration: &ConfigurationEvent) {
    // SAFETY: the attributes' names are the SDK's strings, nul-terminated and alive through the call.
    unsafe {
        let mut job = JobInfo::default();
        for attribute in configuration.attributes() {
            job.active = true;
            let value = &attribute.value;
            let text = || FixedStr::new(&value.string().unwrap_or_default());
            match CStr::from_ptr(attribute.name).to_bytes() {
                b"cargo" => job.cargo = text(),
                b"cargo.mass" => job.cargo_mass = value.float(),
                b"cargo.loaded" => job.cargo_loaded = value.bool(),
                b"is.special.job" => job.special = value.bool(),
                b"source.city" => job.source_city = text(),
                b"source.company" => job.source_company = text(),
                b"destination.city" => job.destination_city = text(),
                b"destination.company" => job.destination_company = text(),
                b"delivery.time" => job.delivery_time = value.u32(),
                b"planned_distance.km" => job.planned_distance_km = value.u32(),
                b"income" => job.income = value.u64(),
                _ => {}
            }
        }
        log!(
            "job: {} ({} kg) from {}, {} to {}, {}",
            job.cargo.as_str(),
            job.cargo_mass,
            job.source_company.as_str(),
            job.source_city.as_str(),
            job.destination_company.as_str(),
            job.destination_city.as_str()
        );
        if let Some(bridge) = bridge::get() {
            bridge.plugin.job.write(&job);
        }
    }
}

/// # Safety
/// Called by the game, as the SDK says: `value` the channel's (or null, no value), alive through the
/// call; `context` the index it was registered with.
unsafe extern "system" fn on_channel(_name: *const c_char, _index: u32, value: *const ScsValue, context: *mut c_void) {
    // SAFETY: as the SDK calls it (below), so `on_channel_value` is called.
    unsafe {
        crate::hooks::contained("a telemetry channel", (), || on_channel_value(value, context));
    }
}

/// # Safety
/// As [`on_channel`].
unsafe fn on_channel_value(value: *const ScsValue, context: *mut c_void) {
    // SAFETY: `value` is the SDK's, of the type the channel was registered with (each `Field` reads its own),
    // or null.
    unsafe {
        let Some(&(_, _, field)) = CHANNELS.get(context as usize) else { return };
        let mut s = SNAPSHOT.lock().unwrap_or_else(|e| e.into_inner());
        // A null value means the channel currently has no value (e.g. no truck); reset to the default.
        let Some(value) = value.as_ref() else {
            reset(&mut s, field);
            return;
        };
        match field {
            Field::Placement => {
                let p = value.dplacement();
                (s.x, s.y, s.z) = (p.x, p.y, p.z);
                (s.heading, s.pitch, s.roll) = (p.heading, p.pitch, p.roll);
            }
            Field::TrailerPlacement => {
                let p = value.dplacement();
                s.trailer_pose_known = p.x.is_finite() && p.z.is_finite() && p.heading.is_finite();
                if s.trailer_pose_known {
                    (s.trailer_x, s.trailer_z, s.trailer_heading) = (p.x, p.z, p.heading);
                }
            }
            Field::Speed => s.speed = value.float(),
            Field::EngineRpm => s.engine_rpm = value.float(),
            Field::Gear => s.gear = value.s32(),
            Field::DisplayedGear => s.displayed_gear = value.s32(),
            Field::CruiseControl => s.cruise_control_speed = value.float(),
            Field::Fuel => s.fuel = value.float(),
            Field::FuelRange => s.fuel_range = value.float(),
            Field::NavigationDistance => s.navigation_distance = value.float(),
            Field::NavigationTime => s.navigation_time = value.float(),
            Field::NavigationSpeedLimit => s.navigation_speed_limit = value.float(),
            Field::GameTime => s.game_time = value.u32(),
            Field::LocalScale => s.local_scale = value.float(),
            Field::DashboardBacklight => s.dashboard_backlight = value.float(),
            Field::ElectricEnabled => s.electric_enabled = value.bool(),
            Field::EngineEnabled => s.engine_enabled = value.bool(),
            Field::ParkingBrake => s.parking_brake = value.bool(),
            Field::LowBeam => s.low_beam = value.bool(),
            Field::HighBeam => s.high_beam = value.bool(),
            Field::LeftBlinker => s.left_blinker = value.bool(),
            Field::RightBlinker => s.right_blinker = value.bool(),
            Field::HeadOffset => {
                let p = value.fplacement();
                (s.head_x, s.head_y, s.head_z) = (p.x, p.y, p.z);
                (s.head_heading, s.head_pitch) = (p.heading, p.pitch);
            }
            Field::Steering => s.steering = value.float(),
            Field::MultiplayerTimeOffset => s.multiplayer_time_offset = value.s32(),
            Field::CoolantTemperature => s.coolant_temperature = value.float(),
            Field::OilTemperature => s.oil_temperature = value.float(),
            Field::BrakeAirPressure => s.brake_air_pressure = value.float(),
            Field::BrakeTemperature => s.brake_temperature = value.float(),
            Field::WearEngine => s.wear_engine = value.float(),
            Field::WearWheels => s.wear_wheels = value.float(),
            Field::WearTransmission => s.wear_transmission = value.float(),
            Field::WearCabin => s.wear_cabin = value.float(),
            Field::WearChassis => s.wear_chassis = value.float(),
            Field::OilPressure => s.oil_pressure = value.float(),
            Field::BatteryVoltage => s.battery_voltage = value.float(),
            Field::Adblue => s.adblue = value.float(),
            Field::AdblueWarning => s.adblue_warning = value.bool(),
            // The game reports litres per kilometre; the snapshot keeps litres per 100 km, as the cab shows it.
            Field::FuelAverage => s.fuel_average = value.float() * 100.0,
            Field::Odometer => s.odometer = value.float(),
            Field::RetarderLevel => s.retarder_level = value.u32() as i32,
            Field::TrailerAttached => s.trailer_attached = value.bool(),
            Field::TrailerWearWheels => s.trailer_wear_wheels = value.float(),
            Field::BatteryWarning => s.battery_warning = value.bool(),
            Field::OilPressureWarning => s.oil_pressure_warning = value.bool(),
            Field::BrakeAirWarning => s.brake_air_warning = value.bool(),
            Field::FuelWarning => s.fuel_warning = value.bool(),
            Field::RestStop => s.rest_stop = value.s32(),
            Field::MandatoryBreak => s.mandatory_break = value.s32(),
            Field::ParkingLight => s.parking_light = value.bool(),
            Field::Beacon => s.beacon = value.bool(),
            Field::Wipers => s.wipers = value.bool(),
            Field::Hazard => s.hazard = value.bool(),
            Field::TrailerWearBody => s.trailer_wear_body = value.float(),
            Field::TrailerWearChassis => s.trailer_wear_chassis = value.float(),
        }
    }
}

fn reset(s: &mut Telemetry, field: Field) {
    let d = Telemetry::default();
    match field {
        Field::Placement => {
            (s.x, s.y, s.z) = (d.x, d.y, d.z);
            (s.heading, s.pitch, s.roll) = (d.heading, d.pitch, d.roll);
        }
        Field::TrailerPlacement => {
            s.trailer_pose_known = false;
            (s.trailer_x, s.trailer_z, s.trailer_heading) = (d.trailer_x, d.trailer_z, d.trailer_heading);
        }
        Field::Speed => s.speed = d.speed,
        Field::EngineRpm => s.engine_rpm = d.engine_rpm,
        Field::Gear => s.gear = d.gear,
        Field::DisplayedGear => s.displayed_gear = d.displayed_gear,
        Field::CruiseControl => s.cruise_control_speed = d.cruise_control_speed,
        Field::Fuel => s.fuel = d.fuel,
        Field::FuelRange => s.fuel_range = d.fuel_range,
        Field::NavigationDistance => s.navigation_distance = d.navigation_distance,
        Field::NavigationTime => s.navigation_time = d.navigation_time,
        Field::NavigationSpeedLimit => s.navigation_speed_limit = d.navigation_speed_limit,
        Field::GameTime => s.game_time = d.game_time,
        Field::LocalScale => s.local_scale = d.local_scale,
        Field::DashboardBacklight => s.dashboard_backlight = d.dashboard_backlight,
        Field::ElectricEnabled => s.electric_enabled = d.electric_enabled,
        Field::EngineEnabled => s.engine_enabled = d.engine_enabled,
        Field::ParkingBrake => s.parking_brake = d.parking_brake,
        Field::LowBeam => s.low_beam = d.low_beam,
        Field::HighBeam => s.high_beam = d.high_beam,
        Field::LeftBlinker => s.left_blinker = d.left_blinker,
        Field::RightBlinker => s.right_blinker = d.right_blinker,
        Field::HeadOffset => {
            (s.head_x, s.head_y, s.head_z) = (d.head_x, d.head_y, d.head_z);
            (s.head_heading, s.head_pitch) = (d.head_heading, d.head_pitch);
        }
        Field::Steering => s.steering = d.steering,
        Field::MultiplayerTimeOffset => s.multiplayer_time_offset = d.multiplayer_time_offset,
        Field::CoolantTemperature => s.coolant_temperature = d.coolant_temperature,
        Field::OilTemperature => s.oil_temperature = d.oil_temperature,
        Field::BrakeAirPressure => s.brake_air_pressure = d.brake_air_pressure,
        Field::BrakeTemperature => s.brake_temperature = d.brake_temperature,
        Field::WearEngine => s.wear_engine = d.wear_engine,
        Field::WearWheels => s.wear_wheels = d.wear_wheels,
        Field::WearTransmission => s.wear_transmission = d.wear_transmission,
        Field::WearCabin => s.wear_cabin = d.wear_cabin,
        Field::WearChassis => s.wear_chassis = d.wear_chassis,
        Field::OilPressure => s.oil_pressure = d.oil_pressure,
        Field::BatteryVoltage => s.battery_voltage = d.battery_voltage,
        Field::Adblue => s.adblue = d.adblue,
        Field::AdblueWarning => s.adblue_warning = d.adblue_warning,
        Field::FuelAverage => s.fuel_average = d.fuel_average,
        Field::Odometer => s.odometer = d.odometer,
        Field::RetarderLevel => s.retarder_level = d.retarder_level,
        Field::TrailerAttached => s.trailer_attached = d.trailer_attached,
        Field::TrailerWearWheels => s.trailer_wear_wheels = d.trailer_wear_wheels,
        Field::BatteryWarning => s.battery_warning = d.battery_warning,
        Field::OilPressureWarning => s.oil_pressure_warning = d.oil_pressure_warning,
        Field::BrakeAirWarning => s.brake_air_warning = d.brake_air_warning,
        Field::FuelWarning => s.fuel_warning = d.fuel_warning,
        Field::RestStop => s.rest_stop = d.rest_stop,
        Field::MandatoryBreak => s.mandatory_break = d.mandatory_break,
        Field::ParkingLight => s.parking_light = d.parking_light,
        Field::Beacon => s.beacon = d.beacon,
        Field::Wipers => s.wipers = d.wipers,
        Field::Hazard => s.hazard = d.hazard,
        Field::TrailerWearBody => s.trailer_wear_body = d.trailer_wear_body,
        Field::TrailerWearChassis => s.trailer_wear_chassis = d.trailer_wear_chassis,
    }
}

/// The trailer under the truck, as the game publishes it: its brand and name, how it hangs (`chain.type`) and
/// what it carries (`body.type`), its plate and how many wheels it rides on. An empty attribute set means none
/// is hitched.
///
/// # Safety
/// As [`on_configuration`].
unsafe fn on_trailer(configuration: &ConfigurationEvent) {
    // SAFETY: the attributes' names are the SDK's strings, nul-terminated and alive through the call.
    unsafe {
        let mut trailer = TrailerInfo::default();
        for attribute in configuration.attributes() {
            trailer.attached = true;
            match CStr::from_ptr(attribute.name).to_bytes() {
                b"wheels.count" => {
                    trailer.wheel_count = attribute.value.u32().min(MAX_WHEEL_POSITIONS as u32);
                    continue;
                }
                b"wheel.position" => {
                    if let (Some(position), Some(slot)) =
                        (attribute.value.fvector(), trailer.wheel_positions.get_mut(attribute.index as usize))
                    {
                        if position.iter().all(|coordinate| coordinate.is_finite()) {
                            *slot = position;
                        }
                    }
                    continue;
                }
                _ => {}
            }
            let Some(value) = attribute.value.string() else { continue };
            match CStr::from_ptr(attribute.name).to_bytes() {
                b"brand" => trailer.brand = FixedStr::new(&value),
                b"name" => trailer.name = FixedStr::new(&value),
                b"chain.type" => trailer.chain_type = FixedStr::new(&value),
                b"body.type" => trailer.body_type = FixedStr::new(&value),
                b"license.plate" => trailer.plate = FixedStr::new(&value),
                _ => {}
            }
        }
        log!(
            "trailer: {} {} ({} / {}), plate {:?}, {} wheels",
            trailer.brand.as_str(),
            trailer.name.as_str(),
            trailer.chain_type.as_str(),
            trailer.body_type.as_str(),
            trailer.plate.as_str(),
            trailer.wheel_count
        );
        if let Some(bridge) = bridge::get() {
            bridge.plugin.trailer.write(&trailer);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;
    use std::mem::discriminant;

    use super::*;

    /// The channel table is the only thing binding a telemetry field to the game: a field left out of it, or a
    /// channel name registered twice, would go unnoticed until a cab read a value that never changed.
    #[test]
    fn every_field_has_one_channel() {
        let mut fields = HashSet::new();
        let mut names = HashSet::new();
        for &(name, _, field) in CHANNELS {
            assert!(names.insert(name), "channel {name} is registered twice");
            assert!(fields.insert(discriminant(&field)), "a field is registered twice");
        }
        for field in Field::ALL {
            assert!(fields.contains(&discriminant(field)), "a field has no channel in CHANNELS");
        }
        assert_eq!(fields.len(), Field::ALL.len(), "Field::ALL and Field disagree");
    }

    #[test]
    fn trailer_pose_channel_targets_the_first_trailer() {
        let channel = CHANNELS
            .iter()
            .find(|(_, _, field)| discriminant(field) == discriminant(&Field::TrailerPlacement))
            .expect("the trailer placement field has a channel");
        assert_eq!(channel.0, "trailer.0.world.placement");
        assert_eq!(channel.1, SCS_VALUE_TYPE_DPLACEMENT);
    }
}
