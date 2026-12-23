# Jelly Origin, beauty look: shot list

The prompts behind the sixteen `beauty-*.webp` photos in `jellyshops/packages/storefront-themes/src/themes/jelly-origin/assets/`, made on
23 December 2026. For new ones, convert with `scripts/theme-photos-to-webp.mjs`. Keep the names, sizes and the products' positions, and nothing else has to change. The look itself is in
`presets/beauty.json` in the same theme folder.

## House style

Paste this before every prompt:

> Realistic product photograph for a small British bath and beauty shop. Soft daylight from a window on the left, gentle shadows falling to
> the right, no hard flash. Surfaces are matt and simple: pale porcelain-blue tiles or paper (#DFE8EF), off-white stone (#FBFCFD), and now
> and then a deep beetroot-red painted wall (#6B1D33). Containers are plain: milk-white, deep blue glass (#3B5F7A), beetroot red and dusty
> rose, with a little brushed brass and pale beech wood. Labels are blank, with no text, letters, logos or brand marks anywhere. No people and
> no faces. Eye-level view, 70 mm lens look, f/5.6, the product sharp from front to back. Calm, clean and slightly cool in colour. No flowers
> scattered about, no splashes, no floating objects, no glitter.

The same product must look the same in every picture it appears in: make the product photo first, then use it as the reference picture for
the shelf, tile and header photos.

## Photos

Product cards and the product page show the full 4:5 photo. Some small places (the bag, search suggestions) may crop it, so keep the whole product
inside the middle 1000 x 1000 px.

| File | Size and shape | Where it is used | Prompt |
| --- | --- | --- | --- |
| `beauty-hero.webp` | 1600 x 1067, wide | Header photo at the top of the home page, with white words low on the left. Phones show only a tall strip around the middle and right | A deep beetroot-red painted wall. In the right half, a waist-high ledge covered in pale porcelain-blue square tiles. On the ledge, from left to right: two stacked bars of soap (dusty rose on oat), a tall milk-white pump bottle with a brass pump, a deep blue glass dropper bottle, and a low white jar. The left half is only the plain red wall, dark and even, with nothing on it. The pump bottle stands about two thirds of the way across |
| `beauty-story.webp` | 1200 x 960, 5:4 | Home page story, on a beetroot-red band | A wide deep-blue ceramic bowl full of smooth white cream on a pale wooden worktop, a wooden spoon resting in it. A beetroot-red bottle with a white cap behind it on the left, a small white jar with a dusty rose lid in front on the right. Pale blue wall behind. Tidy, like a workshop between two batches |
| `beauty-look.webp` | 1200 x 900, 4:3 | "Two steps before breakfast" (shop the look). Two pins sit on the products | A straight white shelf against pale porcelain-blue square tiles, seen square on. The white face cream jar with the beetroot lid (same as `beauty-face-cream`) stands on the shelf with its middle 36% from the left edge and 61% down from the top. The deep blue glass dropper bottle of serum (same as `beauty-face-serum`) stands with its middle 66% from the left edge and 52% down. Clear space around both. At the far left a small blue pot with a few green sprigs, at the far right one rolled dusty rose towel. Nothing else |
| `beauty-tile-skincare.webp` | 1000 x 1250, 4:5 | Home page category tile and the Skincare collection | The white cream jar, here with a dusty rose lid, in front on the left and the deep blue dropper bottle just behind on the right, on a mid-blue surface with a pale blue wall |
| `beauty-tile-body.webp` | 1000 x 1250, 4:5 | Home page category tile and the Bath and body collection | A beetroot-red pump bottle with a white pump on the left. On the right two rolled towels, blue on white, with an oat-coloured bar of soap on top. Pale oat stone surface, pale blue wall |
| `beauty-tile-hair.webp` | 1000 x 1250, 4:5 | Home page category tile and the Hair collection | A deep blue shampoo bottle with a white cap on the left and a pale wooden wide-tooth comb standing on its end beside it, leaning on the wall. Dusty rose surface, very pale pink wall |
| `beauty-face-cream.webp` | 1000 x 1250, 4:5 | Daily face cream: cards and product page. First pin of the shelf photo | A low milk-white jar with a wide beetroot-red lid and a small blank pale-blue label, centred on a plain porcelain-blue background |
| `beauty-face-serum.webp` | 1000 x 1250, 4:5 | Hydrating face serum: cards and product page. Second pin of the shelf photo | A deep blue glass bottle with a brass collar, a beetroot-red dropper bulb and a blank white label, centred on a plain porcelain-blue background |
| `beauty-cream-cleanser.webp` | 1000 x 1250, 4:5 | Oat cream cleanser: cards and product page | A dusty rose squeeze tube standing on its white cap, blank white label, centred on a plain porcelain-blue background |
| `beauty-body-wash.webp` | 1000 x 1250, 4:5 | Rosemary body wash: cards and product page | A soft-blue bottle with a white pump and a blank white label, centred on a plain porcelain-blue background |
| `beauty-soap-bar.webp` | 1000 x 1250, 4:5 | Oat soap bar: cards and product page | An oat-coloured rectangular bar of soap with rounded edges and a plain pressed oval, resting on a shallow mid-blue ceramic dish, centred on a plain porcelain-blue background |
| `beauty-shampoo.webp` | 1000 x 1250, 4:5 | Everyday shampoo: cards and product page | A tall beetroot-red bottle with a square white cap and a blank pale-blue label, centred on a plain porcelain-blue background |
| `beauty-hair-comb.webp` | 1000 x 1250, 4:5 | Wide-tooth comb: cards and product page, and the Tools collection | A pale beech comb with wide rounded teeth, photographed from above, lying at a slight angle on plain porcelain-blue paper. The whole comb is in the picture |
| `beauty-lip-balm.webp` | 1000 x 1250, 4:5 | Tinted lip balm: cards and product page, and the Make-up collection | A small beetroot-red balm stick with a brass collar, open and turned up to show a sheer rose balm, its cap standing beside it on the right, on a plain porcelain-blue background |
| `beauty-powder-brush.webp` | 1000 x 1250, 4:5 | Soft powder brush: cards and product page | A full, rounded powder brush with a beetroot-red wooden handle, a brass collar and oat bristles tipped in rose, photographed from above, lying diagonally on plain porcelain-blue paper. The whole brush is in the picture |
| `beauty-texture.webp` | 1000 x 1250, 4:5 | Second photo of the face cream and the cleanser (also shown when a shopper points at their cards) | A close view from above of one generous swipe of thick white cream on a smooth mid-blue surface (#8EADC2), with soft ridges and a clear edge. No hand, no container |

## Check before replacing

- The shelf photo: open the home page and see that pin 1 sits on the jar and pin 2 on the bottle. If the photo differs, change `x` and `y` of
  `origin-hotspot-30` and `origin-hotspot-31` in `presets/beauty.json`. Pins show the first two sample products, in the pack's order.
- The header photo: the words must be easy to read on a phone as well as on a desktop screen.
- No lettering appeared on a label (picture generators like to add some).
