import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { NavigationLoading, PagePending } from "@/components/app/NavigationLoading";

const route = vi.hoisted(() => ({status:"idle"}));
vi.mock("@tanstack/react-router",()=>({useRouterState:({select}:{select:(state:typeof route)=>unknown})=>select(route)}));

it("shows immediate navigation feedback and removes it after navigation settles",()=>{
  route.status="idle";const view=render(<NavigationLoading/>);expect(screen.queryByRole("status")).not.toBeInTheDocument();
  route.status="pending";view.rerender(<NavigationLoading/>);expect(screen.getByRole("status")).toHaveTextContent("Đang chuyển màn…");
  route.status="idle";view.rerender(<NavigationLoading/>);expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
it("provides a readable pending page while the new route loads",()=>{
  render(<PagePending/>);expect(screen.getByRole("status",{name:"Đang tải màn hình"})).toHaveTextContent("Đang tải màn hình…");
});
