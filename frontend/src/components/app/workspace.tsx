import { createContext, useContext, useState, type ReactNode } from "react";

type Ctx = { warehouse: string; setWarehouse: (w: string) => void };
const WorkspaceContext = createContext<Ctx | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [warehouse, setWarehouse] = useState("all");
  return (
    <WorkspaceContext.Provider value={{ warehouse, setWarehouse }}>
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const c = useContext(WorkspaceContext);
  if (!c) throw new Error("useWorkspace must be inside WorkspaceProvider");
  return c;
}
