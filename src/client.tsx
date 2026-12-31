import { hydrateRoot, createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";
const root = document.querySelector("#root")!;
const props = JSON.parse(document.querySelector("#state")!.textContent!);
if (props.admin)
  import("./Admin").then(({ Admin }) => createRoot(root).render(<Admin />));
else hydrateRoot(root, <App {...props} />);
