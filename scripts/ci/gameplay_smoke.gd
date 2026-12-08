extends SceneTree

func _initialize() -> void:
    call_deferred("_run_gameplay_checks")

func _run_gameplay_checks() -> void:
    var packed_scene := load("res://scenes/main.tscn") as PackedScene
    if packed_scene == null:
        _fail("Main game scene did not load.")
        return

    var game := packed_scene.instantiate() as Node3D
    root.add_child(game)

    if game.mode != "ready" or game.crew_count != 3:
        _fail("Fresh run did not initialize with the ready state and starter crew.")
        return

    game._start_run()
    game.countdown_time = 0.01
    game._process(0.02)
    if game.mode != "running":
        _fail("Countdown did not transition into active gameplay.")
        return

    game.run_distance = 50.0
    game._process(0.016)
    if game.crew_count < 1300:
        _fail("Passing the crew gates did not apply their expected rewards.")
        return

    game.run_distance = 54.0
    game._process(0.016)
    if game.mode != "boss" or game.boss_hp <= 0.0:
        _fail("Boss encounter did not begin at the first wave marker.")
        return

    game._reset_scene()
    if game.mode != "ready" or game.crew_count != 3 or not game.projectiles.is_empty():
        _fail("Restart did not clear transient combat state and restore the initial run.")
        return

    print("Gameplay smoke passed: title, countdown, gates, boss, and restart.")
    quit(0)

func _fail(message: String) -> void:
    push_error(message)
    quit(1)
