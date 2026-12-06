Export a mod's sound banks again.

    vmb update soundbank <mod_name> [<bank_name>]

### Description

Export sound banks added with [add](Command-Add) again, after changing them in Wwise. If no bank name is specified, all banks of the mod will be exported.

### Notes

- Each bank is exported from the `.bnk` file it was added from. The path to it is kept in the mod's `config.json`.
