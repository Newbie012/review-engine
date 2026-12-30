import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import { openDashboard } from "../../src/dashboard/app.tsx";
import type { FieldTestModel } from "../glossary.ts";
import { BrowserCaches } from "./browser-caches.ts";

const PRESSABLE = ["button", "tab", "switch", "link", "combobox"];
const QUIET_ROUNDS = 3;
const PATIENCE = 4500;

export class Browser {
  private readonly keyboard = userEvent.setup();
  private dashboard: ReturnType<typeof openDashboard> | undefined;
  private waiting = 0;

  private readonly caches = new BrowserCaches();

  constructor() {
    localStorage.clear();
    vi.stubGlobal("caches", this.caches);
  }

  async open(path: string) {
    history.replaceState(null, "", path);
    window.scrollTo = () => {};
    const element = document.createElement("div");
    document.body.replaceChildren(element);

    act(() => {
      this.dashboard = openDashboard(element);
    });

    await this.waitUntilQuiet();
  }

  holdCaches() {
    this.caches.hold();
  }

  async releaseCaches() {
    this.caches.release();
    await this.waitUntilQuiet();
  }

  updatePage() {
    this.caches.replaceText("last-dashboard.ts", "last-dashboard-before.ts");
  }

  close() {
    act(() => this.dashboard?.unmount());
  }

  async waitFor(answer: Promise<Response>): Promise<Response> {
    this.waiting += 1;

    try {
      return await answer;
    } finally {
      this.waiting -= 1;
    }
  }

  async waitForText(text: string) {
    await screen.findByText(text, {}, { timeout: PATIENCE });
  }

  async press(name: string) {
    const isNamed = (text: string, element: Element) => {
      return text === name || toText(element).startsWith(`${name} `);
    };

    const [found] = PRESSABLE.flatMap((role) => screen.queryAllByRole(role, { name: isNamed }));

    if (found === undefined) {
      throw new Error(`There is no "${name}" to press. The page says: ${this.readText()}`);
    }

    await this.keyboard.click(found);
    await this.waitUntilQuiet();
  }

  async write(label: string, text: string) {
    const field = screen.getByLabelText(label, { selector: "input, textarea" });
    await this.keyboard.clear(field);
    await this.keyboard.paste(text);
    await this.waitUntilQuiet();
  }

  async type(keys: string) {
    await this.keyboard.keyboard(keys);
    await this.waitUntilQuiet();
  }

  async select(label: string, option: string) {
    await this.press(label);
    await this.choose(option);
  }

  async choose(option: string) {
    const isNamed = (_: string, element: Element) => {
      return toText(element) === option || toText(element).startsWith(`${option} `);
    };

    await this.keyboard.click(screen.getByRole("option", { name: isNamed }));
    await this.waitUntilQuiet();
  }

  async openHint(text: string) {
    const [found] = screen.getAllByText(text);

    if (found !== undefined) {
      await this.keyboard.hover(found);
    }

    await this.waitUntilQuiet();
  }

  findLink(name: string): string | null {
    return screen.queryByRole("link", { name })?.getAttribute("href") ?? null;
  }

  listResults(): string[] {
    return screen.queryAllByRole("option").map(toText);
  }

  readText(): string {
    return toText(document.body);
  }

  listIcons(): string[] {
    const icons = document.querySelectorAll('link[rel="icon"]');
    return [...icons].map((icon) => icon.getAttribute("href") ?? "");
  }

  listPictures(): string[] {
    return [...document.querySelectorAll("img")].map(
      (picture) => picture.getAttribute("src") ?? "",
    );
  }

  listItems(): string[] {
    return within(screen.getByRole("main")).queryAllByRole("listitem").map(toText);
  }

  listTabs(): string[] {
    return screen.queryAllByRole("tab").map(toText);
  }

  listLocks(): string[] {
    const dates = document.querySelectorAll<HTMLElement>("input[type=date]");

    return ["textbox", "combobox", "switch", "button"]
      .flatMap((role) => screen.queryAllByRole(role))
      .concat(...dates)
      .filter((element) => element.matches(":disabled, [aria-disabled=true], [readonly]"))
      .map((element) => element.ariaLabel ?? toText(element));
  }

  listStatuses(): string[] {
    return screen
      .queryAllByRole("status")
      .map(toText)
      .filter((text) => text !== "");
  }

  isOn(label: string): boolean {
    return screen.getByRole("switch", { name: label }).ariaChecked === "true";
  }

  listFields(): FieldTestModel[] {
    return [...document.querySelectorAll<HTMLElement>("form label, section label")].map((label) => {
      const [field] = screen
        .getAllByLabelText(toText(label))
        .filter((element) => element.ariaHidden !== "true");

      return {
        label: toText(label),
        value:
          field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
            ? field.value
            : field?.ariaChecked === "true",
        isLocked: field?.matches(":disabled, [aria-disabled=true]") ?? false,
      };
    });
  }

  readTable(name: string): string[][] {
    const rows = within(screen.getByRole("table", { name })).getAllByRole("row");
    return rows.map((row) => [...row.children].map(toText));
  }

  private async waitUntilQuiet() {
    let quietRounds = 0;

    while (quietRounds < QUIET_ROUNDS) {
      const before = document.body.innerHTML;
      await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
      const isQuiet = this.waiting === 0 && document.body.innerHTML === before;
      quietRounds = isQuiet ? quietRounds + 1 : 0;
    }
  }
}

function toText(element: Element): string {
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];

  while (texts.nextNode()) {
    parts.push(texts.currentNode.textContent ?? "");
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}
