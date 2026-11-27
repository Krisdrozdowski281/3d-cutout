# 3d cutout use cases

The studio turns a reference image into an interactive 3D cutaway and a review still. You can rotate and zoom the model, click parts to inspect them, or separate the whole assembly. Once the still is approved, the studio can export a landscape or portrait MP4.

## Original project reference

- [Nyxera’s original Cutaway post on X](https://x.com/Nyxera0x/status/2118689860437315679) is the visual reference Kris supplied for the project.
- [Upstream Cutaway repository](https://github.com/Nyxera0x/cutaway) supplies the studio renderer, layout, and film choreography. See the README credits for the exact source commit.
- [Original project discussion](https://chatgpt.com/share/6b05aae7-b884-83ed-8c5c-f7fb7fd262f2) records which parts of the workflow were adapted for the local Codex studio.

## What images work best?

The dashboard accepts **one JPG, JPEG, PNG, or WebP image per build**, up to **30 MB**. A phone photo, product photo, sketch, technical illustration, or AI concept image can work if it clearly shows the subject. Convert HEIC and other unsupported formats to JPG or PNG first.

- **For an everyday object**, use a sharp, evenly lit photo from a three-quarter angle so the front, side, and depth are visible. Keep the entire object in frame with a little space around it. A plain background helps show the outline.
- **For an idea you haven’t built**, use a clean drawing or concept image with consistent proportions and distinct parts. Pick the view that best explains the shape.
- **For a cutaway where the internals matter**, use a clear exploded diagram, labelled cutaway illustration, or teardown photo that shows how the parts fit. Verify the model against a reliable diagram or additional photos during still review. The current dashboard takes one image, so keep extra views handy for that check.
- **For original fictional objects**, an exterior-only image is a useful starting point. Treat unseen components as design choices. An image of the outside of a real object cannot establish its hidden parts or exact dimensions.

Avoid motion blur, heavy shadows, clipped edges, strong reflections that hide the shape, and busy backgrounds. For the torch lesson below, use a reference for a simple torch with an incandescent bulb and verify the position of the batteries, switch, bulb, and contacts before adding the circuit activity.

## Sample images and a reusable prompt

Use **Try a sample** in the dashboard to browse 20 references across **How it works**, **Product design**, and **Concept art**. There are assembled objects, exposed cutaways, and exploded views. Choosing one fills the same reference slot as an upload. Click **Build preview** when ready to send it for modelling. The bundled images are AI illustrations for testing. Verify any real mechanism separately before using it in a lesson, repair guide, or product claim.

Use **Image prompt → Copy prompt** or copy the template below into your preferred image generator. Replace every bracketed field. Pick one view: **assembled** for the exterior, **exploded** for the order of parts, or **cutaway** to show the inside in place. Save the result as a JPG, PNG or WebP and upload it to the studio.

```text
Create one reference image of [OBJECT] for a 3D cutaway. Show [VIEW] from a clear three-quarter angle, using [STYLE] and [COLOURS AND MATERIALS].

Make these parts easy to distinguish: [KEY PARTS]. Keep the proportions and assembly consistent. In an exploded view, place the parts in assembly order with small gaps and keep them aligned. In a cutaway, open one side and keep the remaining body recognisable. For an assembled view, keep all parts attached.

Centre the entire object and all parts on a plain light grey background with generous margins. Use soft, even lighting, sharp edges and minimal glare. Use one viewpoint and one object. No text, arrows, borders, logos, watermarks or extra props.
```

For the torch lesson, use **a simple cylindrical torch** as the object, **one exploded view along the barrel axis** as the view, **a realistic classroom illustration** as the style, **a blue plastic body and silver contacts** as the materials, and **the lens, reflector, incandescent bulb, side switch, two batteries, and spring tail cap** as the parts. For a fictional rover, swap in its wheels, suspension, camera mast, chassis, and solar panel.

## Ten ways to use the studio

| Use case | Example |
| --- | --- |
| Product launch videos | Reveal the layers of a mechanical keyboard and reassemble it for the closing shot. |
| E-commerce product demos | Let shoppers turn a backpack around and inspect its pockets, straps, and hardware. |
| Reels and YouTube Shorts | Make a 10-second vertical teardown of a game controller with sound. |
| Car customisation showcases | Separate the body kit, wheels, and visible trim to present a build concept. |
| Engineering explainers | Show how a pump housing, impeller, and seals fit together using verified references. |
| Assembly and repair guides | Use an exploded view to identify parts alongside the manufacturer’s instructions. |
| Game asset showcases | Let players orbit a fictional drone and inspect its chassis, sensors, and motor assemblies. |
| Sci-fi concept art | Turn a mechanical creature illustration into a 3D reveal with imagined internal mechanisms. |
| Museum and classroom exhibits | Let visitors explore a simplified reconstruction of a historic clock mechanism. |
| Design reviews and client pitches | Turn a lamp sketch into a model a client can rotate and inspect before approving the concept. |

## School webapp concept — How Does It Work?

An interactive science website for primary and early secondary pupils. Pupils take familiar objects apart, investigate what each part does, then use what they learned to solve a short challenge.

### First lesson — Inside a Torch

1. **Explore.** Rotate the torch, tap **Take it apart**, and select the batteries, switch, and bulb to learn what each does.
2. **Predict.** Ask whether the bulb will light when the switch is open. Let pupils choose an answer, then flip the switch to test it.
3. **Fix it.** Give pupils a torch with a gap in the circuit. When they restore the connection and close the switch, the bulb lights up.

**Primary school.** Use short labels, optional narration, and a simple fix-it challenge.

**Early secondary.** Put a circuit diagram beside the 3D view and ask pupils to explain their prediction using the idea of a complete circuit.

**Next lessons.** Explore bicycle gears, how a lock works, or what’s inside a computer mouse. A historic clock could become a museum or classroom exhibit.

The existing studio provides rotation, zoom, part selection, and teardown. The school webapp would add teacher-reviewed models, simple simulations, and questions. Pupils would open a lesson and use touch or keyboard controls without accounts or image uploads. Teachers or content creators would prepare the models in the studio first.
