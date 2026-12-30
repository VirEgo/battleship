import * as THREE from 'three';

/** Release a model or scene owned by this board. Ship parts often share the same resources. */
export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse(object => {
    if (object instanceof THREE.Sprite) {
      // Sprites share a geometry internally across all boards; only the label's map is ours.
      materials.add(object.material);
      if (object.material.map) textures.add(object.material.map);
    } else if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material);
      }
      if (object instanceof THREE.InstancedMesh) object.dispose();
    } else if (object instanceof THREE.DirectionalLight || object instanceof THREE.PointLight) {
      object.dispose();
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}
