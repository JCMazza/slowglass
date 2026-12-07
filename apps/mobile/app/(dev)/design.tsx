/** Dev route (owner W1; SPEC-029 SG-UI-024): colour, shape and art tokens, the type scale and the icon set. */
import {
  ArtTokens,
  ColorTokens,
  GalleryFrame,
  IconSheet,
  ShapeTokens,
  TypeSpecimen,
} from '../../../../packages/design-system/src/gallery/index';

export { RouteErrorBoundary as ErrorBoundary } from '../../src/shared/ui/index';

export default function DesignTokens() {
  return (
    <GalleryFrame title="Tokens and type" testID="dev-design">
      <ColorTokens />
      <ShapeTokens />
      <ArtTokens />
      <TypeSpecimen />
      <IconSheet />
    </GalleryFrame>
  );
}
