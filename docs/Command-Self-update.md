Update vmb to the newest release.

    vmb self-update [--pre]

### Description

Download the newest release from GitHub and install it in vmb's folder. Without `--pre` it only takes full releases; with it, pre-releases too.

It replaces `vmb.exe`, `.template`, `.template-vmf`, `resources` and `LICENSE`. Changes you made to a template are lost. Your mods are left alone. If anything fails, vmb is left as it was.

It only works in vmb.exe. To update vmb run from source, use git.

Once a day, other commands also check for a new version. While a newer one is out, they say so at the end.
