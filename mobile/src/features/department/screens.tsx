// The department tabs: each department brings its own Home, Requests and Directory (docs/guide/10-ui-system.md templates).
import { useDepartment } from "./DepartmentContext";
import { PartsAdminHome, PartsRequests, PartsShopsPage } from "./partsAdmin";
import { TowAdminHome, TowCompaniesPage, TowRequests } from "./towAdmin";

export function DeptHome() {
  const { active } = useDepartment();
  if (active.key === "MANAGE_TOWING") return <TowAdminHome />;
  return <PartsAdminHome />;
}

export function DeptRequests() {
  const { active } = useDepartment();
  if (active.key === "MANAGE_TOWING") return <TowRequests />;
  return <PartsRequests />;
}

/** `back`: opened outside the department tabs (the /admin/shops and /admin/tow routes). */
export function DeptDirectory({ back = false }: { back?: boolean }) {
  const { active } = useDepartment();
  if (active.key === "MANAGE_TOWING") return <TowCompaniesPage back={back} />;
  return <PartsShopsPage back={back} />;
}
