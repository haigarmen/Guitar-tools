import React from "react";
import { createRoot } from "react-dom/client";
import SignalLab from "./apps/signal-lab/SignalLab.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <SignalLab />
  </React.StrictMode>
);
