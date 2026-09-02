# raw/ — payload bytes omitted from the evidence bundle

The landing zone's `raw/<source_card_id>/<version>/<sha256>` objects are the
fixture payloads exactly as served, content-addressed (the key IS the sha256 of
the bytes). They are not committed: corpora never enter Git, and no file may sit
under a key it does not hash to (`LocalRawObjectStore.get` would refuse it as
`ObjectCorrupt`). The objects this sample run landed:

- `raw/gb-dfe-nc-2014/2014-09-01/05c01291ed15b8ed5abeb291d8d95d605b605e88258464d9f2e586e8ad58880b` (1663 bytes)
- `raw/gb-dfe-nc-2014/2014-09-01/3b3f4aaf7aa1bdffa8953f696fdeb1a308ad2707258647796d9ded07c47bda9d` (1640 bytes)
- `raw/gb-dfe-nc-2014/2014-09-01/c700fcc3a22fae4c832afe274bb41fcf7adbdabae3a9770c3f34b32a2a453814` (1640 bytes)

`../../zone-keys.txt` lists every key of the zone, these included.
