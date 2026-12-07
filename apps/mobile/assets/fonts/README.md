# Fonts (owner W1; SPEC-029 SG-UI-011..013)

Three families, all under the SIL Open Font License 1.1 (the licence text for each family sits next to its
faces). Static faces only, so no weight or italic is ever synthesised. The expo-font key for each face is its
file name without `.ttf` (see `packages/design-system/src/tokens/type.ts`).

Downloaded on 2026-12-07 from the type designers' own repositories (or the Google Fonts repository for Instrument
Serif), pinned to a commit. No changes were made to any file.

| Family | Role | Source (pinned commit) | Licence file |
|---|---|---|---|
| Instrument Serif | Display (headings) | `github.com/google/fonts` @ `4662aa00aa3cbe69de11428b65ead922c2ab9683`, `ofl/instrumentserif/` | `OFL-InstrumentSerif.txt` |
| Instrument Sans | Interface, the person's words | `github.com/Instrument/instrument-sans` @ `7fa22308a3d0c94ee2b3cd537a1196b65db34a3e`, `fonts/ttf/` | `OFL-InstrumentSans.txt` |
| Newsreader | Hollis's prose and letters | `github.com/productiontype/Newsreader` @ `cfcb4f7af0e52c25e8df2a2431814c8e5fe2e155`, `fonts/static/ttf/` | `OFL-Newsreader.txt` |

## SHA-256

| File | SHA-256 |
|---|---|
| InstrumentSerif-Regular.ttf | `498efd461f6ddfcb7a111bf9a565709d2085d48201d501ead960d93e84ffbb88` |
| InstrumentSerif-Italic.ttf | `08939b8bdf534afec24ae0ef5e03f948940cd9a8fe08e7fecbad040e62327385` |
| InstrumentSans-Regular.ttf | `69fd3f7c467c70c1f73b232812407f688f3d87dd7a801ea7281aa97d29cf53d5` |
| InstrumentSans-Medium.ttf | `56ba599d12b7cf2fff4eebf46d29253231b6f49bc5b6ce7733dfbf3d7940bfae` |
| InstrumentSans-SemiBold.ttf | `7151cf505f897e17b4e9b956293b5a60046ec39da3923a8feba29ce86fd14e12` |
| Newsreader16pt-Regular.ttf | `0636887c9f72f77ce188f0b31029be58e65adae5a47e6d2887ad5020c2c75036` |
| Newsreader16pt-Italic.ttf | `292646cbb948153511e308fa80def59959746d70114bd0936ba0a7f67a33181d` |
| Newsreader16pt-Medium.ttf | `ee2f66ee4c6c313acf211c952211f8c6c0c0d9fa6a17cd0ec0ceba13418b1aed` |
| Newsreader72pt-Medium.ttf | `47c65bcb8b25f1521feb5e3c9ac26cc2bab26853cc9098d5a762d21fd826e254` |

## Reserved font names

The OFL lets us bundle and ship these files unchanged. If we ever subset or modify a face, check each family's
Reserved Font Name clause in its licence file first and rename the face if it requires that.
