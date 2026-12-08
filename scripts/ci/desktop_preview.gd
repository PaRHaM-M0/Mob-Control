extends SceneTree

func _initialize() -> void:
    call_deferred("_capture_preview")

func _capture_preview() -> void:
    var packed_scene := load("res://scenes/main.tscn") as PackedScene
    if packed_scene == null:
        push_error("Unable to load the main scene for desktop preview.")
        quit(1)
        return

    var game := packed_scene.instantiate() as Node3D
    root.add_child(game)
    game._start_run()
    game.countdown_time = -0.5
    for _frame in range(4):
        await process_frame
    quit(0)
