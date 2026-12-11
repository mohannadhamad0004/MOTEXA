import { ServiceMapScreen } from "../../features/shared/ServiceMapScreen";

// Full-screen map of every place (tow companies and parts shops) with layer chips; opened from the Home hero.
export default function CustomerMapPage() {
  return <ServiceMapScreen mode="all" />;
}
