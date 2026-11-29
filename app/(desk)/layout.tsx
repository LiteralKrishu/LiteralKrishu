import DeskExperience from '@/components/desk/DeskExperience';

// One persistent 3D desk for the home page and every project, so moving between them never reloads the scene.
export default function DeskLayout({ children }: { children: React.ReactNode }) {
  return <DeskExperience>{children}</DeskExperience>;
}
