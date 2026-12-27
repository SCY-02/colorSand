# 工坊美术提示词与来源

## 四季关卡

内置 image_gen 生成两张原始图集，存于 `art/source/paintings`。用途为关卡上色、选关和画册。共同风格为精细彩砂浮雕，左上光源，完整无字画面。

spring-summer.png

A production illustration atlas for an original premium miniature colored sand art game. EXACTLY SIX separate full bleed sand artworks, strict seamless 2 columns by 3 rows rectangular grid of equal panels, overall portrait aspect ratio 1:1 (square sheet with 6 landscape panels each 3:2). No margins, no dividing lines. Every panel a distinct intricate handcrafted bas-relief made entirely from thousands of tiny sparkling colored sand grains, soft upper-left light, raised rims and tactile subtle shadows, gorgeous storybook charm, large cute subjects, lush layered foreground and background, no text no lettering. Top left: SPRING big golden rising sun in pink dawn over terraced green hills, daisies and a little farmhouse. Top right: SPRING bright blue sky and fluffy cream clouds with a flying swallow over pink cherry tree river and bridge. Middle left: SPRING closeup large crimson poppies with yellow centers and ladybug in a sunny meadow. Middle right: SUMMER massive green tree in sunshine with tree swing, picnic blanket beside lake. Bottom left: SUMMER adorable orange goldfish swimming amid lily pads, underwater bubbles, clear deep turquoise blue pond. Bottom right: SUMMER large luminous purple butterfly perched on pink hydrangeas, blue violet dusk meadow. Each scene fills its entire rectangular cell. Consistent premium fine sand material; no frames, no gaps.

autumn-winter.png

Landscape 3:2 production illustration atlas. EXACTLY FOUR full bleed distinct landscape sand artworks in a strict 2 by 2 grid, equal quadrants, no dividers or margins. Each quadrant a distinct intricate handcrafted bas-relief made entirely from thousands of tiny sparkling colored sand grains, soft upper-left light, raised rims and tactile subtle shadows, gorgeous storybook charm, large cute subjects, lush layered foreground and background. Top left AUTUMN: sunny harvest garden, amber sun in blue sky, large purple butterfly above red dahlias and green leaves with pumpkins, red maples and rolling golden hills. Top right AUTUMN: cute spotted fawn curled beneath a golden orange maple tree, red mushrooms, red wildflowers, green moss, dusty blue sky. Bottom left WINTER: charming orange cottage with snow-covered roof, warm lit windows among snowy pine trees on the shore of a blue lake under a pale golden sun, blue sky. Bottom right WINTER: close-up of an adorable curled sleeping orange tabby kitten with red scarf on sage green knitted blanket under a snowy window, bright blue sky and golden sun outside, purple butterfly ornament on left, red berries and pine branches. Consistent premium miniature colored sand diorama texture everywhere. No frames no text no letters. Full bleed 4 separate panels.

## 工坊改版

`art/source/backgrounds/atelier-v2.png` 用于首页和关卡的工坊背景。提示词：Portrait 9:20 background plate for an original premium mobile sand painting game, physically rendered cozy miniature Japanese craft atelier in warm honey oak and sage green. Straight down view of a broad very pale cream linen work mat occupying central 83 percent width and 90 percent height, tiny bamboo brush, window shadows and sage leaves at the edges. Golden hour daylight upper left, no text, no UI, no frames, no board, no artwork, no jars.

`art/source/decorations/cover-v2.png` 用于首页封面。提示词：Landscape 4:3 illustration, straight-down flat sand painting. A sleeping ginger-and-cream kitten curled up on a sage green meadow with tiny daisies, small honey sun, muted dusty blue sky, hand-poured colorful fine sand grains with clean readable silhouettes, softly raised textured relief, soft natural upper-left light. No text, no frame, no surrounding props, no logos.

两张原图由内置 image_gen 生成。`tools/redesign_art.py` 负责裁切和压缩，并按同一左上光源制作胡桃木边框、浅木和深绿按钮、透明玻璃瓶及四枚道具图标。关卡和画册缩略图由对应的运行时区域数据导出。

工具：当前 ChatGPT 内置 image_gen；未调用付费 API。

## 概念图

文件：`art/concepts/workshop-v1.png`，用途：整体风格参考，不进入运行包。

Prompt: Create a polished portrait actual gameplay concept for premium casual mobile game Miniature Sand Art, cozy handcrafted warm wooden workshop, soft stylized 3D fine colored sand grains, rounded edges, natural upper-left lighting and soft ambient occlusion. Top compact level information; upper half precisely 7 by 7 rounded sand cakes in coral red, honey yellow, sage green, sky blue, lavender and peach inside wooden frame; middle exactly six transparent glass sand storage jars; lower half framed sand artwork of a cute sitting kitten; bottom wooden tool buttons. Board above painting. Quiet warm ivory and oak palette. No emoji, gibberish, plastic or neon.

## 基础材质样本

文件：`art/references/material-samples-v1.png`，参考：上述概念图。

Prompt: Production sprite sample sheet, transparent background, 3 columns by 2 rows, generous gutters, no text. Top row: coral red, honey yellow, sky blue sand cakes. Bottom row: square oak board frame, empty transparent glass storage jar with wooden cork, rounded horizontal oak button. Orthographic UI view, identical soft upper-left light, handmade rounded edges, fine colored sand texture, premium cozy miniature sand art. No lettering, emoji or scenery.

验收：样本的红黄蓝颗粒与木色协调，但砂块外形略有差异，且生成结果背景未满足可直接导入的透明要求。因此样本保留作参考；六色运行砂块共用原有精确透明轮廓，再叠加从红色样本内部提取的同一颗粒明度纹理。木框与按钮由确定性木纹程序生成，避免把背景或白边带入游戏。

## 后续独立资源提示词

统一前缀：Miniature Sand Art, Cozy Handcrafted Diorama, Soft Stylized 3D, Premium Casual Mobile Game, Warm Wooden Workshop, Soft Ambient Occlusion, Fine Colored Sand Texture. Orthographic UI camera, upper-left soft daylight, warm oak and ivory palette, transparent background, isolated object, no text, no emoji, no neon, no plastic.

- 储砂瓶 256×384：single empty clear glass sand jar, cork lid, straight-on front, subtle edge highlights, transparent interior, no sand, no backdrop or cast shadow outside silhouette。
- 道具图标 256×256：single handcrafted wooden [undo arrow / hint lamp / pigment dropper / shuffle arrows], bold readable silhouette at 40px, restrained detail。
- 特殊砂块 256×256：same rounded-square neutral sand cake silhouette as runtime blocks, engraved [horizontal groove / vertical groove / five-point star], grayscale tintable relief。
- 特效 256×256：sparse fine neutral sand specks, soft tiny grains, no glow, transparent canvas, suitable for runtime tinting。

作品使用运行时同一分区自动导出，不分别生图。构图参考小猫概念，当前关卡递进保持原设计（小猫位于第十关）。
