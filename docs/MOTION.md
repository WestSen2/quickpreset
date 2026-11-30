# Motion and interaction standard

## Goal

The app should feel responsive and polished without making the user wait. Motion explains what changed, where a panel came from, or which preset is active. It should not decorate routine editing.

## Timing

| Interaction | Target |
| --- | --- |
| Hover and press feedback | 100–150 ms |
| Preset selection and image crossfade | 140–200 ms |
| Dialog entrance | 160–220 ms |
| Dialog exit | 120–180 ms |
| Panel or popover transition | 180–240 ms |
| Toast entrance and exit | 140–200 ms |

No routine interface animation should exceed 300 ms. Exits are faster than entrances. Slider values and dragging update immediately and never wait for an animation to finish.

## Motion rules

- Animate transform and opacity for interface movement.
- Crossfade rendered photo frames when preset parameters change instead of interpolating expensive CSS filters.
- Use a shared active indicator for preset selection.
- Keep exits interruptible and avoid queued animation chains.
- Preserve content visibility if animation code fails.
- Use real progress for long decode/export tasks; never use a fake looping percentage.
- Pause or simplify nonessential work while the user is actively dragging a control.

## Reduced motion

`MotionConfig` follows the user's operating system preference. Global CSS also reduces template and component animation when `prefers-reduced-motion: reduce` is active. Reduced motion removes spatial movement and shortens fades; it does not remove state feedback, focus indicators, or functionality.

## Input behavior

- Visible controls have hover, focus, active, and disabled states.
- Every pointer workflow has a keyboard-accessible alternative.
- `O` opens a photo, `E` opens export, and `R` resets adjustments when a photo is loaded.
- Holding Space shows the original. Releasing it restores the edit.
- Dialogs support Escape and focus management through Radix UI.
- Touch interactions do not depend on hover.

## Performance budget

The editing workspace targets 60 fps during normal interaction. Avoid layout animation, large blurred surfaces over the photo, and continuous decorative animation. Profile preset switching and slider dragging with real high-resolution images before adding more visual effects.
