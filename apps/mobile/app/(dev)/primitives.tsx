/** Dev route (owner W1; SPEC-029 SG-UI-024): every primitive, in either theme and with Reduce Motion on or off. */
import {
  ButtonsSection,
  ControlsSection,
  GalleryFrame,
  SheetSection,
  SurfacesSection,
} from '../../../../packages/design-system/src/gallery/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function Primitives() {
  return (
    <GalleryFrame title="Primitives" testID="dev-primitives">
      <ButtonsSection />
      <SurfacesSection />
      <ControlsSection />
      <SheetSection />
    </GalleryFrame>
  );
}
