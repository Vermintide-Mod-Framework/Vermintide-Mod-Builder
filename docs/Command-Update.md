Update a mod's sound banks.

    vmb update soundbank <mod_name> [<bank_name>]

### Description

Update the mod's sound banks from the `.bnk` files they were added from with [add](Command-Add). This is needed after changing the banks in Wwise. If no bank name is specified, all banks of the mod will be updated.

### Notes

- The path to each bank's `.bnk` file is kept in the mod's `config.json`.
- A bank listed without a `.bnk` file isn't updated. See [add](Command-Add).
