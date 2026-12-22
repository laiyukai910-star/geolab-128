# Ecology models

The [catalogue](catalog.json) lists each local file as
`[file stem, collection, Chinese name, English name, source URL]`. Append `.glb` to the
stem. The mesh files are licensed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Publisher | Collections | Files |
| --- | --- | ---: |
| [3DAssets.dev](https://3dassets.dev/license) | Birds, temperate flora, livestock, ocean giants, deep sea, Australian wildlife, lake, rainforest, reptiles and amphibians, savanna, stylized trees, temperate forest ecology | 425 |
| [Quaternius](https://github.com/trebeljahr/quaternius-showcase/blob/main/LICENSES.md) | Ultimate Animated Animals, Animated Fish, Cute Fish, Ultimate Nature, Simple Nature | 105 |
| [Kenney](https://kenney.nl/assets/nature-kit) | Nature Kit, additional vegetation | 29 |

Numeric IDs refer to the original 3DAssets.dev asset pages. The Quaternius and Kenney GLBs
come from [quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase/tree/main/public/glb)
and [tge-assets](https://github.com/Hidencod/tge-assets/tree/main/packs/nature-kit), respectively.
The older Kenney collection under vendor/cc0 is separate.

Search in **Layers > Model catalogue**. GLBs are local, fetched on demand. The renderer
combines parts in their rest pose using material and vertex colours. It uses the simulation's
movement, habitat and dimensions, not embedded animation clips or the original asset scale.
[Mesh assignments](../../src/lifeAssets.js) describe visual proxies. A catalogue entry
does not create a new species, population or habitat observation.
