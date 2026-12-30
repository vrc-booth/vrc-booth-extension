import "@/assets/tailwind.css";
import "./preview.css";
import { mount } from "svelte";
import Preview from "./Preview.svelte";
import { installPreviewNetworkGuard } from "./network";

installPreviewNetworkGuard();
mount(Preview, { target: document.getElementById("root")! });
