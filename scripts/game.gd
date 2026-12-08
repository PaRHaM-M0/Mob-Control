extends Node3D

const MAGE: PackedScene = preload("res://assets/characters/Mage.glb")
const KNIGHT: PackedScene = preload("res://assets/characters/Knight.glb")
const BARBARIAN: PackedScene = preload("res://assets/characters/Barbarian.glb")
const SKELETON: PackedScene = preload("res://assets/characters/Skeleton_Warrior.glb")
const PINE_A: PackedScene = preload("res://assets/environment/trees/tree_pineTallA_detailed.glb")
const PINE_B: PackedScene = preload("res://assets/environment/trees/tree_pineTallB_detailed.glb")
const OAK: PackedScene = preload("res://assets/environment/trees/tree_oak.glb")
const TREE_DETAIL: PackedScene = preload("res://assets/environment/trees/tree_detailed.glb")
const ROUND_PINE: PackedScene = preload("res://assets/environment/trees/tree_pineRoundC.glb")
const PINE_DEFAULT: PackedScene = preload("res://assets/environment/trees/tree_pineDefaultA.glb")
const BUSH: PackedScene = preload("res://assets/environment/trees/plant_bushDetailed.glb")
const ROCK: PackedScene = preload("res://assets/environment/trees/rock_largeC.glb")

const WAVE_HP := [150.0, 1000.0, 186.0, 124.0]
const BOSS_AT := [55.0, 122.0, 194.0, 274.0]
const MAX_VISIBLE_CREW := 9
const WORLD_LOOP := 180.0

var rng := RandomNumberGenerator.new()
var mode := "ready"
var crew_count := 3
var wave_index := 0
var boss_hp := 0.0
var run_distance := 0.0
var player_x := 0.0
var target_x := 0.0
var shot_clock := 0.0
var gate_cursor := 0
var boss_gate_done := -1
var smoke_gameplay_logged := false
var crew_wear := 0.0
var shake_time := 0.0
var countdown_time := 0.0
var projectiles: Array[Dictionary] = []
var foliage: Array[Dictionary] = []
var road_dashes: Array[MeshInstance3D] = []
var normal_gates: Array[Dictionary] = []
var big_gates: Array[Dictionary] = []
var crew_units: Array[Dictionary] = []
var enemy_units: Array[Dictionary] = []
var active_boss: Dictionary = {}
var player_leader: Dictionary = {}

var camera: Camera3D
var hud: CanvasLayer
var count_label: Label
var wave_label: Label
var boss_panel: PanelContainer
var boss_title: Label
var boss_bar: ProgressBar
var start_overlay: Control
var start_panel: PanelContainer
var start_button: Button
var message_label: Label
var countdown_label: Label
var hint_label: Label
var result_overlay: Control
var result_panel: PanelContainer
var result_title: Label
var result_button: Button

func _ready() -> void:
    rng.randomize()
    _build_world()
    _build_hud()
    _reset_scene()
    set_process(true)

func _process(delta: float) -> void:
    var dt := minf(delta, 0.05)
    if mode == "countdown":
        countdown_time -= dt
        var value := maxi(0, ceili(countdown_time))
        countdown_label.text = str(value) if value > 0 else "GO!"
        if countdown_time <= -0.45:
            countdown_label.hide()
            hint_label.show()
            mode = "running"
            print("MOB_RUSH_COUNTDOWN_COMPLETE")
        return
    if mode != "running" and mode != "boss":
        _animate_idle(dt)
        return

    if mode == "running":
        var next_boss: float = BOSS_AT[wave_index]
        if run_distance >= next_boss - 2.2:
            mode = "boss"
            boss_hp = WAVE_HP[wave_index]
            boss_bar.max_value = boss_hp
            boss_bar.value = boss_hp
            boss_title.text = "BOSS  %02d" % (wave_index + 1)
            boss_panel.show()
            hint_label.hide()
        else:
            run_distance += 8.0 * dt
            if not smoke_gameplay_logged and run_distance >= 1.0:
                smoke_gameplay_logged = true
                print("MOB_RUSH_GAMEPLAY_ADVANCED")
            _resolve_normal_gates()
            _resolve_boss_gate()

    player_x = move_toward(player_x, target_x, dt * 5.6)
    _update_world_motion(dt)
    _update_combat(dt)
    _update_projectiles(dt)
    _update_hud_numbers()
    if shake_time > 0.0:
        shake_time = maxf(0.0, shake_time - dt)
        camera.position.x = player_x * 0.22 + rng.randf_range(-0.12, 0.12) * shake_time * 8.0
    else:
        camera.position.x = lerpf(camera.position.x, player_x * 0.22, dt * 4.0)

func _build_world() -> void:
    var world := WorldEnvironment.new()
    var environment := Environment.new()
    environment.background_mode = Environment.BG_SKY
    var sky := Sky.new()
    var sky_material := ProceduralSkyMaterial.new()
    sky_material.sky_top_color = Color("#3276b5")
    sky_material.sky_horizon_color = Color("#f8c99a")
    sky_material.ground_bottom_color = Color("#324a3b")
    sky_material.ground_horizon_color = Color("#94a47d")
    sky.sky_material = sky_material
    environment.sky = sky
    environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
    environment.ambient_light_energy = 0.72
    environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
    var android_runtime := OS.get_name() == "Android"
    environment.glow_enabled = not android_runtime
    environment.glow_intensity = 0.34
    environment.glow_bloom = 0.08
    environment.fog_enabled = true
    environment.fog_light_color = Color("#e9bd98")
    environment.fog_density = 0.0045 if not android_runtime else 0.0025
    world.environment = environment
    add_child(world)

    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-48.0, -32.0, 0.0)
    sun.light_color = Color("#ffe4c1")
    sun.light_energy = 1.25
    sun.shadow_enabled = OS.get_name() != "Android"
    sun.directional_shadow_max_distance = 48.0
    add_child(sun)

    camera = Camera3D.new()
    camera.fov = 47.0
    camera.near = 0.08
    camera.far = 175.0
    camera.position = Vector3(0.0, 6.4, 10.8)
    add_child(camera)
    camera.look_at(Vector3(0.0, 1.3, -9.0), Vector3.UP)
    camera.current = true

    _build_terrain_and_road()
    _build_forest()
    _build_hills()
    _build_gates()
    _build_crowds()

func _build_terrain_and_road() -> void:
    var ground := MeshInstance3D.new()
    var ground_mesh := PlaneMesh.new()
    ground_mesh.size = Vector2(250.0, 230.0)
    ground.mesh = ground_mesh
    ground.position = Vector3(0.0, -0.24, -70.0)
    ground.material_override = _noise_material(Color("#3c7a49"), Color("#88a857"), 11.0, 0.92)
    add_child(ground)

    var verge_left := _plane(Vector2(3.0, 190.0), Vector3(-5.6, -0.02, -70.0), Color("#a9a58a"))
    var verge_right := _plane(Vector2(3.0, 190.0), Vector3(5.6, -0.02, -70.0), Color("#a9a58a"))
    add_child(verge_left)
    add_child(verge_right)

    var road := MeshInstance3D.new()
    var road_mesh := PlaneMesh.new()
    road_mesh.size = Vector2(8.4, 190.0)
    road.mesh = road_mesh
    road.position = Vector3(0.0, 0.02, -70.0)
    road.material_override = _road_material()
    add_child(road)

    for side in [-1.0, 1.0]:
        var edge := _plane(Vector2(0.13, 190.0), Vector3(side * 3.93, 0.055, -70.0), Color("#f4d29a"))
        add_child(edge)
    for i in range(24):
        var dash := _plane(Vector2(0.12, 2.15), Vector3(0.0, 0.056, 15.0 - i * 5.65), Color("#fff3d7"))
        add_child(dash)
        road_dashes.append(dash)

    # Low shoulder barriers catch the warm sunset light and give the run a strong frame.
    for side in [-1.0, 1.0]:
        for i in range(10):
            var rail := _box(Vector3(0.16, 0.56, 9.5), Vector3(side * 4.32, 0.31, 7.0 - i * 12.0), Color("#d7b985"), 0.06)
            add_child(rail)
            var post := _box(Vector3(0.25, 0.92, 0.25), Vector3(side * 4.32, 0.45, 2.0 - i * 12.0), Color("#657a76"), 0.1)
            add_child(post)

func _build_forest() -> void:
    var tree_scenes: Array[PackedScene] = [PINE_A, PINE_B, OAK, TREE_DETAIL, ROUND_PINE, PINE_DEFAULT]
    for side in [-1.0, 1.0]:
        for i in range(8):
            var scene: PackedScene = tree_scenes[(i + int(side < 0.0) * 2) % tree_scenes.size()]
            var tree := scene.instantiate() as Node3D
            add_child(tree)
            var progress := 12.0 + float(i) * 10.2 + rng.randf_range(-2.0, 2.0)
            var scale_factor := rng.randf_range(1.25, 2.1)
            tree.scale = Vector3.ONE * scale_factor
            tree.rotation.y = rng.randf_range(0.0, TAU)
            var x: float = side * rng.randf_range(6.4, 12.7)
            tree.position = Vector3(x, 0.0, -progress)
            foliage.append({"node": tree, "progress": progress, "base": progress, "x": x, "scale": scale_factor})

        for i in range(8):
            var bush: Node3D = BUSH.instantiate() as Node3D
            add_child(bush)
            var progress := 7.0 + float(i) * 8.7 + rng.randf_range(-2.0, 2.0)
            var x: float = side * rng.randf_range(5.0, 7.1)
            bush.scale = Vector3.ONE * rng.randf_range(0.62, 1.1)
            bush.rotation.y = rng.randf_range(0.0, TAU)
            bush.position = Vector3(x, 0.0, -progress)
            foliage.append({"node": bush, "progress": progress, "base": progress, "x": x, "scale": bush.scale.x})

        for i in range(4):
            var rock: Node3D = ROCK.instantiate() as Node3D
            add_child(rock)
            var progress := 15.0 + float(i) * 13.0 + rng.randf_range(-3.0, 3.0)
            var x: float = side * rng.randf_range(5.1, 8.4)
            rock.scale = Vector3(rng.randf_range(0.45, 1.15), rng.randf_range(0.45, 0.92), rng.randf_range(0.45, 1.1))
            rock.position = Vector3(x, 0.0, -progress)
            foliage.append({"node": rock, "progress": progress, "base": progress, "x": x, "scale": 1.0})

func _build_hills() -> void:
    for i in range(6):
        var mountain := MeshInstance3D.new()
        mountain.mesh = _mountain_mesh(rng.randf_range(9.0, 18.0), rng.randf_range(16.0, 30.0), rng.randf_range(10.0, 18.0))
        var tints: Array[Color] = [Color("#758b75"), Color("#839478"), Color("#a18e7e")]
        var tint: Color = tints[i % 3]
        mountain.material_override = _simple_material(tint, 0.95)
        mountain.position = Vector3(-36.0 + i * 9.1, -0.4, -94.0 - rng.randf_range(0.0, 14.0))
        mountain.rotation.y = rng.randf_range(-0.5, 0.5)
        add_child(mountain)

func _build_gates() -> void:
    for i in range(15):
        var distance := 9.0 + i * 18.0
        var pair_left := _make_gate(-1.86, distance, "+1", Color("#18b7ff"), false)
        var pair_right := _make_gate(1.86, distance, "+99", Color("#ffb329"), false)
        normal_gates.append({"distance": distance, "left": pair_left, "right": pair_right, "resolved": false})

    for i in range(4):
        var at: float = BOSS_AT[i] - 9.0
        var right_value := "+1000"
        if i == 2: right_value = "+742"
        if i == 3: right_value = "+405"
        var left_value := "×99"
        if i == 3: left_value = "×99999"
        var left := _make_gate(-1.86, at, left_value, Color("#22b6ff"), true)
        var right := _make_gate(1.86, at, right_value, Color("#ffb329"), true)
        big_gates.append({"distance": at, "left": left, "right": right, "wave": i})

func _make_gate(x: float, distance: float, label_text: String, glow: Color, large: bool) -> Node3D:
    var root := Node3D.new()
    root.position = Vector3(x, 0.0, -distance)
    add_child(root)
    var width := 2.7 if large else 2.45
    var height := 2.5 if large else 2.16
    var frame_color := Color("#f5d47b") if large else Color("#d8cba8")
    var post_height := height * 0.52
    for side in [-1.0, 1.0]:
        var post := _box(Vector3(0.16, post_height, 0.18), Vector3(side * width * 0.48, post_height * 0.5, 0.0), frame_color, 0.07)
        root.add_child(post)
        var foot := _box(Vector3(0.44, 0.15, 0.34), Vector3(side * width * 0.48, 0.075, 0.0), Color("#253a50"), 0.08)
        root.add_child(foot)
    var lintel := _box(Vector3(width, 0.19, 0.23), Vector3(0.0, height, 0.0), frame_color, 0.09)
    root.add_child(lintel)
    var panel := _box(Vector3(width * 0.83, height * 0.52, 0.12), Vector3(0.0, height * 0.59, -0.035), glow.darkened(0.25), 0.16)
    root.add_child(panel)
    var panel_mesh := panel.mesh as BoxMesh
    var panel_material := StandardMaterial3D.new()
    panel_material.albedo_color = glow.darkened(0.35)
    panel_material.emission_enabled = true
    panel_material.emission = glow
    panel_material.emission_energy_multiplier = 0.85
    panel_material.metallic = 0.08
    panel_material.roughness = 0.3
    panel.material_override = panel_material
    var trim := _box(Vector3(width * 0.88, 0.07, 0.2), Vector3(0.0, 0.22, 0.02), glow.lightened(0.22), 0.08)
    root.add_child(trim)
    var label := Label3D.new()
    label.text = label_text
    label.font_size = 72 if large else 64
    label.pixel_size = 0.0068
    label.outline_size = 9
    label.outline_modulate = Color("#172436")
    label.modulate = Color.WHITE
    label.position = Vector3(0.0, height * 0.59, 0.14)
    label.no_depth_test = false
    root.add_child(label)
    var glow_strip := _box(Vector3(0.065, height * 0.7, 0.08), Vector3(-width * 0.42, height * 0.52, 0.11), glow, 0.04)
    var glow_mat := StandardMaterial3D.new()
    glow_mat.albedo_color = glow
    glow_mat.emission_enabled = true
    glow_mat.emission = glow
    glow_mat.emission_energy_multiplier = 2.2
    glow_strip.material_override = glow_mat
    root.add_child(glow_strip)
    return root

func _build_crowds() -> void:
    player_leader = _spawn_character(MAGE, Color("#b5d9ff"), Vector3(0.0, 0.0, -1.3), 1.08, "Idle", PI)
    _make_crowd(crew_count)

func _spawn_character(scene: PackedScene, tint: Color, position: Vector3, scale_factor: float, anim: String, yaw: float = 0.0) -> Dictionary:
    var root := scene.instantiate() as Node3D
    add_child(root)
    root.position = position
    root.rotation.y = yaw
    root.scale = Vector3.ONE * scale_factor
    _tint_character(root, tint)
    var animation_player := root.find_child("AnimationPlayer", true, false) as AnimationPlayer
    if animation_player:
        if animation_player.has_animation(anim):
            var clip := animation_player.get_animation(anim)
            if anim in ["Running_A", "Running_B", "Idle", "1H_Ranged_Shooting"]:
                clip.loop_mode = Animation.LOOP_LINEAR
            animation_player.play(anim)
            if anim in ["Running_A", "Running_B"]:
                animation_player.seek(rng.randf_range(0.0, maxf(0.01, clip.length)), true)
    return {"node": root, "anim": animation_player, "run": anim}

func _tint_character(root: Node, tint: Color) -> void:
    for node in root.find_children("*", "MeshInstance3D", true, false):
        var mesh_node := node as MeshInstance3D
        if mesh_node.mesh == null:
            continue
        for surface in range(mesh_node.mesh.get_surface_count()):
            var source := mesh_node.get_active_material(surface)
            if source is BaseMaterial3D:
                var material := source.duplicate() as BaseMaterial3D
                material.albedo_color = material.albedo_color * tint
                mesh_node.set_surface_override_material(surface, material)

func _make_crowd(amount: int) -> void:
    var visual_count := mini(MAX_VISIBLE_CREW, amount)
    var palette: Array[PackedScene] = [MAGE, KNIGHT, MAGE, KNIGHT]
    while crew_units.size() < visual_count:
        var i := crew_units.size()
        var column := i % 5
        var row := i / 5
        var x := (float(column) - 2.0) * 0.66
        var z := 1.1 + float(row) * 0.78 + rng.randf_range(-0.08, 0.08)
        var unit := _spawn_character(palette[i % palette.size()], Color("#77bbff"), Vector3(x, 0.0, z), rng.randf_range(0.84, 0.98), "Running_A", PI)
        crew_units.append(unit)
    while crew_units.size() > visual_count:
        var removed: Dictionary = crew_units.pop_back()
        (removed.node as Node3D).queue_free()
    for i in range(crew_units.size()):
        var column := i % 5
        var row := i / 5
        var node := crew_units[i].node as Node3D
        node.position = Vector3((float(column) - 2.0) * 0.66, 0.0, 1.1 + float(row) * 0.78)

func _spawn_enemy_wave(index: int) -> void:
    for enemy in enemy_units:
        (enemy.node as Node3D).queue_free()
    enemy_units.clear()
    var count := 8
    for i in range(count):
        var col := i % 5
        var row := i / 5
        var scene: PackedScene = SKELETON if i % 3 != 0 else KNIGHT
        var tint := Color("#ff8878") if i % 3 != 0 else Color("#ff665f")
        var x := (float(col) - 2.0) * 0.72 + rng.randf_range(-0.12, 0.12)
        var z := -23.0 - float(row) * 0.72
        var unit := _spawn_character(scene, tint, Vector3(x, 0.0, z), rng.randf_range(0.85, 1.03), "Running_A", 0.0)
        enemy_units.append(unit)
    if active_boss.has("node"):
        (active_boss.node as Node3D).queue_free()
    var boss_scene: PackedScene = BARBARIAN if index % 2 == 0 else KNIGHT
    active_boss = _spawn_character(boss_scene, Color("#ff8274"), Vector3(0.0, 0.0, -42.0), 1.8, "Idle", 0.0)

func _update_world_motion(_dt: float) -> void:
    for i in range(road_dashes.size()):
        var dash_z := 15.0 - float(i) * 5.65 + run_distance
        road_dashes[i].position.z = fposmod(dash_z + 165.8, 180.8) - 165.8
    var player_root := player_leader.node as Node3D
    player_root.position.x = player_x
    player_root.position.y = sin(Time.get_ticks_msec() * 0.006) * 0.025
    player_root.rotation.z = -player_x * 0.055
    for i in range(crew_units.size()):
        var node := crew_units[i].node as Node3D
        var column := i % 5
        node.position.x = (float(column) - 2.0) * 0.66 + player_x * 0.38
        node.position.y = sin(Time.get_ticks_msec() * 0.006 + node.position.z * 0.5) * 0.018
    var boss_distance: float = BOSS_AT[wave_index] - run_distance
    var boss_node := active_boss.node as Node3D
    boss_node.position = Vector3(0.5 + sin(run_distance * 0.08) * 0.28, 0.0, -maxf(3.0, boss_distance - 1.5))
    for i in range(enemy_units.size()):
        var node := enemy_units[i].node as Node3D
        var z_offset := -maxf(2.0, boss_distance + 1.8) + (float(i / 5) * 0.72)
        node.position.z = z_offset
        node.position.x = (float(i % 5) - 2.0) * 0.72 + sin(Time.get_ticks_msec() * 0.001 + i) * 0.035
    for item in foliage:
        var progress: float = item.progress
        while progress < run_distance - 14.0:
            progress += WORLD_LOOP
        item.progress = progress
        var node := item.node as Node3D
        node.position.z = -(progress - run_distance)
    for gate in normal_gates:
        var z := -(float(gate.distance) - run_distance)
        (gate.left as Node3D).position.z = z
        (gate.right as Node3D).position.z = z
        var visible: bool = z < 12.0 and z > -100.0 and not gate.resolved
        (gate.left as Node3D).visible = visible
        (gate.right as Node3D).visible = visible
    for gate in big_gates:
        var z := -(float(gate.distance) - run_distance)
        (gate.left as Node3D).position.z = z
        (gate.right as Node3D).position.z = z
        var visible: bool = z < 18.0 and z > -100.0 and int(gate.wave) >= wave_index
        (gate.left as Node3D).visible = visible
        (gate.right as Node3D).visible = visible
    camera.position.y = 6.25 + sin(run_distance * 0.055) * 0.08
    camera.look_at(Vector3(player_x * 0.12, 1.35, -9.8), Vector3.UP)

func _update_combat(dt: float) -> void:
    shot_clock -= dt
    if shot_clock <= 0.0:
        shot_clock = 0.62 if mode == "running" else 0.48
        _fire_projectile()
    if mode == "boss":
        run_distance += 0.35 * dt
        var rate := 12.0 + 1.55 * sqrt(float(maxi(0, crew_count)))
        boss_hp = maxf(0.0, boss_hp - rate * dt)
        crew_wear += rate * 0.018 * dt
        var lost := int(crew_wear)
        if lost > 0:
            crew_count = maxi(0, crew_count - lost)
            crew_wear -= float(lost)
            _make_crowd(crew_count)
        boss_bar.value = boss_hp
        if boss_hp <= 0.0:
            _defeat_boss()
        elif crew_count <= 0:
            _end_run(false)

func _fire_projectile() -> void:
    var projectile := Node3D.new()
    projectile.name = "EnergyBolt"
    var casing := MeshInstance3D.new()
    var cylinder := CylinderMesh.new()
    cylinder.top_radius = 0.085
    cylinder.bottom_radius = 0.11
    cylinder.height = 0.48
    cylinder.radial_segments = 10
    casing.mesh = cylinder
    casing.rotation.x = PI * 0.5
    var casing_mat := StandardMaterial3D.new()
    casing_mat.albedo_color = Color("#72d7ff")
    casing_mat.metallic = 0.72
    casing_mat.roughness = 0.22
    casing_mat.emission_enabled = true
    casing_mat.emission = Color("#3abaff")
    casing_mat.emission_energy_multiplier = 1.7
    casing.material_override = casing_mat
    projectile.add_child(casing)
    var core := MeshInstance3D.new()
    var core_mesh := SphereMesh.new()
    core_mesh.radius = 0.09
    core_mesh.height = 0.18
    core_mesh.radial_segments = 10
    core_mesh.rings = 6
    core.mesh = core_mesh
    core.position.z = -0.23
    var core_mat := StandardMaterial3D.new()
    core_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    core_mat.albedo_color = Color("#efffff")
    core_mat.emission_enabled = true
    core_mat.emission = Color("#63d7ff")
    core_mat.emission_energy_multiplier = 3.8
    core.material_override = core_mat
    projectile.add_child(core)
    var trail := GPUParticles3D.new()
    trail.amount = 20
    trail.lifetime = 0.28
    trail.explosiveness = 0.0
    trail.emitting = true
    trail.position.z = 0.15
    var particle_mat := ParticleProcessMaterial.new()
    particle_mat.direction = Vector3(0.0, 0.0, 1.0)
    particle_mat.spread = 28.0
    particle_mat.initial_velocity_min = 0.15
    particle_mat.initial_velocity_max = 0.8
    particle_mat.gravity = Vector3.ZERO
    particle_mat.scale_min = 0.035
    particle_mat.scale_max = 0.09
    particle_mat.color = Color("#63d7ff")
    trail.process_material = particle_mat
    var particle_mesh := SphereMesh.new()
    particle_mesh.radius = 0.065
    particle_mesh.height = 0.13
    var particle_mat3d := StandardMaterial3D.new()
    particle_mat3d.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    particle_mat3d.albedo_color = Color("#91e7ff")
    particle_mat3d.emission_enabled = true
    particle_mat3d.emission = Color("#31bfff")
    particle_mat3d.emission_energy_multiplier = 2.0
    particle_mesh.material = particle_mat3d
    trail.draw_pass_1 = particle_mesh
    projectile.add_child(trail)
    add_child(projectile)
    var muzzle := Vector3(player_x, 1.27, -1.8)
    var target: Vector3
    var target_kind := "enemy"
    var target_node: Node3D
    if mode == "boss" or BOSS_AT[wave_index] - run_distance < 20.0:
        target_node = active_boss.node as Node3D
        target = target_node.global_position + Vector3(0.0, 1.35, 0.0)
        target_kind = "boss"
    else:
        target_node = enemy_units[rng.randi_range(0, enemy_units.size() - 1)].node as Node3D
        target = target_node.global_position + Vector3(0.0, 1.05, 0.0)
    projectile.global_position = muzzle
    projectile.look_at(target, Vector3.UP)
    var shooter_anim := player_leader.anim as AnimationPlayer
    if shooter_anim and shooter_anim.has_animation("Spellcast_Shoot"):
        shooter_anim.play("Spellcast_Shoot")
        _return_to_run(shooter_anim)
    projectiles.append({"node": projectile, "from": muzzle, "target": target, "target_node": target_node, "kind": target_kind, "progress": 0.0})

func _return_to_run(animation_player: AnimationPlayer) -> void:
    await get_tree().create_timer(0.43).timeout
    if is_instance_valid(animation_player) and mode != "ready" and animation_player.has_animation("Running_A"):
        animation_player.play("Running_A")

func _update_projectiles(dt: float) -> void:
    for i in range(projectiles.size() - 1, -1, -1):
        var item: Dictionary = projectiles[i]
        var projectile := item.node as Node3D
        item.progress = minf(1.0, float(item.progress) + dt * 2.25)
        var target_node: Node3D = item.target_node
        var goal: Vector3 = target_node.global_position + Vector3(0.0, 1.2, 0.0) if is_instance_valid(target_node) else item.target
        var origin: Vector3 = item.from
        var t: float = float(item.progress)
        projectile.global_position = origin.lerp(goal, t) + Vector3(0.0, sin(t * PI) * 1.2, 0.0)
        if t >= 1.0:
            _impact(goal, str(item.kind))
            projectile.queue_free()
            projectiles.remove_at(i)

func _impact(at: Vector3, kind: String) -> void:
    var burst := GPUParticles3D.new()
    burst.position = at
    burst.amount = 26
    burst.lifetime = 0.42
    burst.one_shot = true
    burst.explosiveness = 0.94
    burst.emitting = true
    var pmat := ParticleProcessMaterial.new()
    pmat.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
    pmat.emission_sphere_radius = 0.22
    pmat.direction = Vector3(0.0, 0.45, 0.0)
    pmat.spread = 180.0
    pmat.initial_velocity_min = 1.0
    pmat.initial_velocity_max = 5.0
    pmat.gravity = Vector3(0.0, -2.5, 0.0)
    pmat.scale_min = 0.035
    pmat.scale_max = 0.12
    pmat.color = Color("#78dbff") if kind == "boss" else Color("#ffd177")
    burst.process_material = pmat
    var mesh := SphereMesh.new()
    mesh.radius = 0.07
    mesh.height = 0.14
    var mat := StandardMaterial3D.new()
    mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    mat.albedo_color = Color.WHITE
    mat.emission_enabled = true
    mat.emission = Color("#72d8ff")
    mat.emission_energy_multiplier = 2.6
    mesh.material = mat
    burst.draw_pass_1 = mesh
    add_child(burst)
    get_tree().create_timer(0.65).timeout.connect(func() -> void:
        if is_instance_valid(burst):
            burst.queue_free()
    )
    shake_time = 0.12
    if kind == "boss":
        var boss_anim := active_boss.anim as AnimationPlayer
        if boss_anim and boss_anim.has_animation("Hit_A"):
            boss_anim.play("Hit_A")
            boss_anim.queue("Idle")

func _resolve_normal_gates() -> void:
    while gate_cursor < normal_gates.size() and run_distance >= float(normal_gates[gate_cursor].distance):
        var gate: Dictionary = normal_gates[gate_cursor]
        gate.resolved = true
        crew_count = mini(99999, crew_count + (1 if player_x < 0.0 else 99))
        _make_crowd(crew_count)
        _show_message("+%d CREW" % (1 if player_x < 0.0 else 99), Color("#7ad7ff"))
        gate_cursor += 1

func _resolve_boss_gate() -> void:
    if boss_gate_done == wave_index:
        return
    if run_distance >= BOSS_AT[wave_index] - 9.0:
        boss_gate_done = wave_index
        if player_x < 0.0:
            crew_count = mini(99999, crew_count * (99999 if wave_index == 3 else 99))
            _show_message("×%s CREW" % ("99999" if wave_index == 3 else "99"), Color("#72d8ff"))
        else:
            var addition := 1000 if wave_index < 2 else (742 if wave_index == 2 else 405)
            crew_count = mini(99999, crew_count + addition)
            _show_message("+%d CREW" % addition, Color("#ffd17a"))
        _make_crowd(crew_count)

func _defeat_boss() -> void:
    boss_panel.hide()
    _impact((active_boss.node as Node3D).global_position + Vector3(0.0, 1.0, 0.0), "boss")
    (active_boss.node as Node3D).queue_free()
    active_boss.clear()
    crew_wear = 0.0
    wave_index += 1
    if wave_index >= WAVE_HP.size():
        _end_run(true)
        return
    boss_gate_done = -1
    gate_cursor = mini(gate_cursor, normal_gates.size())
    _spawn_enemy_wave(wave_index)
    mode = "running"
    _show_message("BOSS DOWN  •  WAVE %02d" % (wave_index + 1), Color("#ffe39a"))
    shake_time = 0.5

func _end_run(won: bool) -> void:
    mode = "won" if won else "lost"
    boss_panel.hide()
    hint_label.hide()
    result_title.text = "MOB WINS!" if won else "HORDE OVERWHELMED"
    result_button.text = "RUN IT BACK"
    result_overlay.show()
    if won:
        result_title.add_theme_color_override("font_color", Color("#ffe08a"))
    else:
        result_title.add_theme_color_override("font_color", Color("#ff8c84"))

func _reset_scene() -> void:
    for item in projectiles:
        var projectile := item.node as Node3D
        if is_instance_valid(projectile):
            projectile.queue_free()
    projectiles.clear()
    if is_instance_valid(message_label):
        message_label.hide()
        message_label.modulate.a = 0.0
    mode = "ready"
    crew_count = 3
    wave_index = 0
    boss_hp = WAVE_HP[0]
    run_distance = 0.0
    player_x = 0.0
    target_x = 0.0
    shot_clock = 0.0
    gate_cursor = 0
    boss_gate_done = -1
    crew_wear = 0.0
    for gate in normal_gates:
        gate.resolved = false
    for item in foliage:
        item.progress = item.base
        (item.node as Node3D).position.z = -float(item.base)
    for gate in big_gates:
        (gate.left as Node3D).visible = true
        (gate.right as Node3D).visible = true
    _make_crowd(crew_count)
    _spawn_enemy_wave(0)
    result_overlay.hide()
    boss_panel.hide()
    hint_label.hide()
    countdown_label.hide()
    start_overlay.show()

func _animate_idle(_dt: float) -> void:
    if player_leader.has("node") and is_instance_valid(player_leader.node):
        var root := player_leader.node as Node3D
        root.position.y = sin(Time.get_ticks_msec() * 0.0018) * 0.018

func _update_hud_numbers() -> void:
    count_label.text = _format_count(crew_count)
    wave_label.text = "WAVE %02d / 04" % (wave_index + 1)
    if boss_panel.visible:
        boss_bar.value = boss_hp

func _format_count(value: int) -> String:
    if value >= 1000000:
        return "%.1fM" % (float(value) / 1000000.0)
    if value >= 10000:
        return "%.1fK" % (float(value) / 1000.0)
    return str(value)

func _show_message(text: String, color: Color) -> void:
    message_label.text = text
    message_label.add_theme_color_override("font_color", color)
    message_label.modulate.a = 1.0
    message_label.show()
    var tween := create_tween()
    tween.tween_interval(0.62)
    tween.tween_property(message_label, "modulate:a", 0.0, 0.42)
    tween.tween_callback(message_label.hide)

func _build_hud() -> void:
    hud = CanvasLayer.new()
    add_child(hud)
    var root := Control.new()
    root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    root.mouse_filter = Control.MOUSE_FILTER_IGNORE
    hud.add_child(root)

    var top := HBoxContainer.new()
    top.set_anchors_preset(Control.PRESET_TOP_WIDE)
    top.offset_left = 28.0
    top.offset_top = 28.0
    top.offset_right = -28.0
    top.offset_bottom = 108.0
    top.add_theme_constant_override("separation", 14)
    root.add_child(top)

    var crew_card := _panel()
    crew_card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    top.add_child(crew_card)
    var crew_row := HBoxContainer.new()
    crew_row.alignment = BoxContainer.ALIGNMENT_CENTER
    crew_row.add_theme_constant_override("separation", 12)
    crew_card.add_child(crew_row)
    var crew_icon := Label.new()
    crew_icon.text = "●"
    crew_icon.add_theme_color_override("font_color", Color("#55caff"))
    crew_icon.add_theme_font_size_override("font_size", 30)
    crew_row.add_child(crew_icon)
    count_label = Label.new()
    count_label.text = _format_count(crew_count)
    count_label.add_theme_font_size_override("font_size", 38)
    count_label.add_theme_color_override("font_color", Color.WHITE)
    crew_row.add_child(count_label)

    var wave_card := _panel()
    wave_card.custom_minimum_size.x = 185.0
    top.add_child(wave_card)
    wave_label = Label.new()
    wave_label.text = "WAVE 01 / 04"
    wave_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    wave_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
    wave_label.add_theme_font_size_override("font_size", 18)
    wave_label.add_theme_color_override("font_color", Color("#ffe1a3"))
    wave_card.add_child(wave_label)

    boss_panel = _panel()
    boss_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
    boss_panel.anchor_left = 0.14
    boss_panel.anchor_right = 0.86
    boss_panel.offset_top = 128.0
    boss_panel.offset_bottom = 222.0
    root.add_child(boss_panel)
    var boss_vbox := VBoxContainer.new()
    boss_vbox.add_theme_constant_override("separation", 8)
    boss_panel.add_child(boss_vbox)
    boss_title = Label.new()
    boss_title.text = "BOSS 01"
    boss_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    boss_title.add_theme_font_size_override("font_size", 20)
    boss_title.add_theme_color_override("font_color", Color("#ffe6ae"))
    boss_vbox.add_child(boss_title)
    boss_bar = ProgressBar.new()
    boss_bar.custom_minimum_size.y = 20.0
    boss_bar.max_value = WAVE_HP[0]
    boss_bar.value = boss_hp
    boss_bar.show_percentage = false
    var fill := StyleBoxFlat.new()
    fill.bg_color = Color("#ff5360")
    fill.corner_radius_top_left = 10
    fill.corner_radius_top_right = 10
    fill.corner_radius_bottom_left = 10
    fill.corner_radius_bottom_right = 10
    boss_bar.add_theme_stylebox_override("fill", fill)
    var bg := StyleBoxFlat.new()
    bg.bg_color = Color("#283646")
    bg.corner_radius_top_left = 10
    bg.corner_radius_top_right = 10
    bg.corner_radius_bottom_left = 10
    bg.corner_radius_bottom_right = 10
    boss_bar.add_theme_stylebox_override("background", bg)
    boss_vbox.add_child(boss_bar)
    boss_panel.hide()

    hint_label = Label.new()
    hint_label.text = "SWIPE TO STEER  •  BLUE +1     GOLD +99"
    hint_label.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
    hint_label.offset_left = 12.0
    hint_label.offset_top = -92.0
    hint_label.offset_right = -12.0
    hint_label.offset_bottom = -38.0
    hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    hint_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
    hint_label.add_theme_font_size_override("font_size", 17)
    hint_label.add_theme_color_override("font_color", Color("#f5f7ff"))
    hint_label.add_theme_color_override("font_shadow_color", Color("#172638"))
    hint_label.add_theme_constant_override("shadow_offset_x", 2)
    hint_label.add_theme_constant_override("shadow_offset_y", 3)
    root.add_child(hint_label)

    message_label = Label.new()
    message_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
    message_label.anchor_left = 0.1
    message_label.anchor_right = 0.9
    message_label.offset_top = 260.0
    message_label.offset_bottom = 322.0
    message_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    message_label.add_theme_font_size_override("font_size", 30)
    message_label.add_theme_color_override("font_shadow_color", Color("#102134"))
    message_label.add_theme_constant_override("shadow_offset_x", 2)
    message_label.add_theme_constant_override("shadow_offset_y", 3)
    message_label.hide()
    root.add_child(message_label)

    countdown_label = Label.new()
    countdown_label.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
    countdown_label.offset_left = -170.0
    countdown_label.offset_right = 170.0
    countdown_label.offset_top = -150.0
    countdown_label.offset_bottom = 20.0
    countdown_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    countdown_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
    countdown_label.add_theme_font_size_override("font_size", 106)
    countdown_label.add_theme_color_override("font_color", Color.WHITE)
    countdown_label.add_theme_color_override("font_shadow_color", Color("#17344c"))
    countdown_label.add_theme_constant_override("shadow_offset_x", 3)
    countdown_label.add_theme_constant_override("shadow_offset_y", 6)
    countdown_label.hide()
    root.add_child(countdown_label)

    start_overlay = _overlay_panel(root)
    start_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
    (start_overlay.get_child(0) as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
    start_panel = start_overlay.get_node("PanelContainer") as PanelContainer
    start_panel.mouse_filter = Control.MOUSE_FILTER_PASS
    var start_vbox := VBoxContainer.new()
    start_vbox.mouse_filter = Control.MOUSE_FILTER_PASS
    start_vbox.alignment = BoxContainer.ALIGNMENT_CENTER
    start_vbox.add_theme_constant_override("separation", 18)
    start_panel.add_child(start_vbox)
    var eyebrow := Label.new()
    eyebrow.mouse_filter = Control.MOUSE_FILTER_IGNORE
    eyebrow.text = "MOB RUSH  •  CROWD RUNNER"
    eyebrow.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    eyebrow.add_theme_font_size_override("font_size", 16)
    eyebrow.add_theme_color_override("font_color", Color("#6ed4ff"))
    start_vbox.add_child(eyebrow)
    var title := Label.new()
    title.mouse_filter = Control.MOUSE_FILTER_IGNORE
    title.text = "BUILD YOUR\nHERO SQUAD"
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.add_theme_font_size_override("font_size", 42)
    title.add_theme_color_override("font_color", Color.WHITE)
    start_vbox.add_child(title)
    var sub := Label.new()
    sub.mouse_filter = Control.MOUSE_FILTER_IGNORE
    sub.text = "Choose your lane. Break the horde.\nTake down every boss."
    sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    sub.add_theme_font_size_override("font_size", 19)
    sub.add_theme_color_override("font_color", Color("#c5d4e4"))
    start_vbox.add_child(sub)
    start_button = _button("START RUN")
    start_button.pressed.connect(_start_run)
    start_vbox.add_child(start_button)

    result_overlay = _overlay_panel(root)
    result_panel = result_overlay.get_node("PanelContainer") as PanelContainer
    var result_vbox := VBoxContainer.new()
    result_vbox.alignment = BoxContainer.ALIGNMENT_CENTER
    result_vbox.add_theme_constant_override("separation", 18)
    result_panel.add_child(result_vbox)
    result_title = Label.new()
    result_title.text = "MOB WINS!"
    result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    result_title.add_theme_font_size_override("font_size", 42)
    result_vbox.add_child(result_title)
    var result_copy := Label.new()
    result_copy.text = "Your squad pushed through the horde."
    result_copy.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    result_copy.add_theme_font_size_override("font_size", 18)
    result_copy.add_theme_color_override("font_color", Color("#c5d4e4"))
    result_vbox.add_child(result_copy)
    result_button = _button("RUN IT BACK")
    result_button.pressed.connect(_reset_scene)
    result_vbox.add_child(result_button)
    result_overlay.hide()

func _panel() -> PanelContainer:
    var panel := PanelContainer.new()
    panel.add_theme_stylebox_override("panel", _panel_style(Color("#142537"), Color("#78a8c9"), 0.88))
    return panel

func _overlay_panel(parent: Control) -> Control:
    var overlay := Control.new()
    overlay.name = "Overlay"
    overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    parent.add_child(overlay)
    var dim := ColorRect.new()
    dim.color = Color(0.018, 0.035, 0.06, 0.62)
    dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    overlay.add_child(dim)
    var panel := PanelContainer.new()
    panel.name = "PanelContainer"
    panel.set_anchors_preset(Control.PRESET_CENTER)
    panel.anchor_left = 0.08
    panel.anchor_right = 0.92
    panel.anchor_top = 0.36
    panel.anchor_bottom = 0.68
    panel.offset_left = 0.0
    panel.offset_right = 0.0
    panel.offset_top = 0.0
    panel.offset_bottom = 0.0
    panel.add_theme_stylebox_override("panel", _panel_style(Color("#101e30"), Color("#6ea9cf"), 0.96))
    overlay.add_child(panel)
    return overlay

func _panel_style(fill_color: Color, border_color: Color, alpha: float) -> StyleBoxFlat:
    var style := StyleBoxFlat.new()
    style.bg_color = Color(fill_color.r, fill_color.g, fill_color.b, alpha)
    style.border_color = border_color
    style.border_width_left = 1
    style.border_width_top = 1
    style.border_width_right = 1
    style.border_width_bottom = 1
    style.corner_radius_top_left = 22
    style.corner_radius_top_right = 22
    style.corner_radius_bottom_left = 22
    style.corner_radius_bottom_right = 22
    style.content_margin_left = 22.0
    style.content_margin_right = 22.0
    style.content_margin_top = 16.0
    style.content_margin_bottom = 16.0
    style.shadow_color = Color(0.015, 0.035, 0.07, 0.48)
    style.shadow_size = 14
    style.shadow_offset = Vector2(0.0, 6.0)
    return style

func _button(text: String) -> Button:
    var button := Button.new()
    button.text = text
    button.custom_minimum_size = Vector2(0.0, 72.0)
    button.add_theme_font_size_override("font_size", 22)
    button.add_theme_color_override("font_color", Color("#10283b"))
    button.add_theme_color_override("font_hover_color", Color("#10283b"))
    button.add_theme_stylebox_override("normal", _button_style(Color("#ffd260")))
    button.add_theme_stylebox_override("hover", _button_style(Color("#ffe18d")))
    button.add_theme_stylebox_override("pressed", _button_style(Color("#e9a82f")))
    return button

func _button_style(color: Color) -> StyleBoxFlat:
    var style := StyleBoxFlat.new()
    style.bg_color = color
    style.corner_radius_top_left = 18
    style.corner_radius_top_right = 18
    style.corner_radius_bottom_left = 18
    style.corner_radius_bottom_right = 18
    style.shadow_color = Color(0.0, 0.0, 0.0, 0.24)
    style.shadow_size = 9
    style.shadow_offset = Vector2(0.0, 5.0)
    style.content_margin_left = 20.0
    style.content_margin_right = 20.0
    return style

func _start_run() -> void:
    smoke_gameplay_logged = false
    print("MOB_RUSH_RUN_STARTED")
    start_overlay.hide()
    result_overlay.hide()
    hint_label.hide()
    countdown_label.show()
    countdown_time = 3.0
    mode = "countdown"

func _unhandled_input(event: InputEvent) -> void:
    if mode == "ready":
        if event is InputEventScreenTouch and event.pressed:
            _start_run()
        elif event is InputEventMouseButton and event.pressed:
            _start_run()
        return
    if mode != "running" and mode != "boss":
        return
    if event is InputEventScreenDrag:
        target_x = clampf(target_x + event.relative.x * 0.012, -2.55, 2.55)
    elif event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
        target_x = clampf(target_x + event.relative.x * 0.012, -2.55, 2.55)
    elif event is InputEventKey and event.pressed:
        if event.keycode == KEY_LEFT or event.keycode == KEY_A:
            target_x = clampf(target_x - 0.55, -2.55, 2.55)
        elif event.keycode == KEY_RIGHT or event.keycode == KEY_D:
            target_x = clampf(target_x + 0.55, -2.55, 2.55)

func _plane(size: Vector2, position: Vector3, color: Color) -> MeshInstance3D:
    var instance := MeshInstance3D.new()
    var mesh := PlaneMesh.new()
    mesh.size = size
    instance.mesh = mesh
    instance.position = position
    instance.material_override = _simple_material(color, 0.9)
    return instance

func _box(size: Vector3, position: Vector3, color: Color, roughness: float = 0.8) -> MeshInstance3D:
    var instance := MeshInstance3D.new()
    var mesh := BoxMesh.new()
    mesh.size = size
    instance.mesh = mesh
    instance.position = position
    instance.material_override = _simple_material(color, roughness)
    return instance

func _simple_material(color: Color, roughness: float) -> StandardMaterial3D:
    var material := StandardMaterial3D.new()
    material.albedo_color = color
    material.roughness = roughness
    return material

func _noise_material(light: Color, dark: Color, frequency: float, roughness: float) -> ShaderMaterial:
    var shader := Shader.new()
    shader.code = """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform vec3 light_tone : source_color = vec3(0.32, 0.54, 0.27);
uniform vec3 dark_tone : source_color = vec3(0.16, 0.32, 0.17);
uniform float frequency = 11.0;
uniform float roughness_value = 0.92;
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void fragment() {
    float n = noise2(UV * frequency) * 0.72 + noise2(UV * frequency * 4.1) * 0.28;
    ALBEDO = mix(dark_tone, light_tone, smoothstep(0.16, 0.92, n));
    ROUGHNESS = roughness_value;
}
"""
    var material := ShaderMaterial.new()
    material.shader = shader
    material.set_shader_parameter("light_tone", Vector3(light.r, light.g, light.b))
    material.set_shader_parameter("dark_tone", Vector3(dark.r, dark.g, dark.b))
    material.set_shader_parameter("frequency", frequency)
    material.set_shader_parameter("roughness_value", roughness)
    return material

func _road_material() -> ShaderMaterial:
    var shader := Shader.new()
    shader.code = """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void fragment() {
    vec2 p = UV * vec2(120.0, 640.0);
    float grain = noise2(p) * 0.54 + noise2(p * 3.7) * 0.27 + hash21(floor(p * 8.0)) * 0.19;
    float fleck = smoothstep(0.78, 0.97, grain);
    vec3 asphalt = mix(vec3(0.105, 0.137, 0.165), vec3(0.24, 0.265, 0.28), grain * 0.82);
    asphalt = mix(asphalt, vec3(0.34, 0.34, 0.31), fleck * 0.32);
    ALBEDO = asphalt;
    ROUGHNESS = 0.91;
    METALLIC = 0.015;
}
"""
    var material := ShaderMaterial.new()
    material.shader = shader
    return material

func _mountain_mesh(width: float, height: float, depth: float) -> ArrayMesh:
    var vertices := PackedVector3Array([
        Vector3(-width * 0.5, 0, -depth * 0.5), Vector3(width * 0.5, 0, -depth * 0.5),
        Vector3(width * 0.5, 0, depth * 0.5), Vector3(-width * 0.5, 0, depth * 0.5),
        Vector3(rng.randf_range(-width * 0.18, width * 0.18), height, rng.randf_range(-depth * 0.14, depth * 0.14))
    ])
    var indices := PackedInt32Array([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 0, 3, 2, 0, 2, 1])
    var arrays: Array = []
    arrays.resize(Mesh.ARRAY_MAX)
    arrays[Mesh.ARRAY_VERTEX] = vertices
    arrays[Mesh.ARRAY_INDEX] = indices
    var mesh := ArrayMesh.new()
    mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
    return mesh
