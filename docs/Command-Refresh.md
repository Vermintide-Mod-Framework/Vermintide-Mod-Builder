Make ToolCenter compile changes to a mod's levels.

    vmb refresh <mod_name>

### Description

ToolCenter's compiler only recompiles files its folder watcher reports as changed, and the watcher doesn't see changes inside the Content's links to a mod. So changes made in the mod's folder, outside the editor, aren't compiled.

`vmb refresh` makes the mod's links in the Content again, which the watcher does see: compile in ToolCenter after it, and the changed files are compiled.

[watch](Command-Watch) runs it on every change.
