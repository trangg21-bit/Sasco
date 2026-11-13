import { CategoryKind } from "@/types/category.types";
import { CategoryPage } from "./CategoryPage";

/** Ba màn hình danh mục, mỗi màn một route và một mục con trong menu "Danh mục". */
export const ProductTypesPage = () => <CategoryPage key={CategoryKind.ProductTypes} kind={CategoryKind.ProductTypes} />;
export const ProductGroupsPage = () => <CategoryPage key={CategoryKind.ProductGroups} kind={CategoryKind.ProductGroups} />;
export const UnitsPage = () => <CategoryPage key={CategoryKind.Units} kind={CategoryKind.Units} />;
