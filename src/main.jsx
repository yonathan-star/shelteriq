import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./styles/global.css";
import DemoGateway from './demo/DemoGateway.jsx';

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <DemoGateway/>
  </StrictMode>
);
