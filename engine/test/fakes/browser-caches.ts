export class BrowserCaches {
  private readonly texts = new Map<string, string>();
  private holding: PromiseWithResolvers<void> | undefined;

  open(name: string) {
    return Promise.resolve({
      put: async (path: string, response: Response) => {
        this.texts.set(name + path, await response.text());
      },
      match: async (path: string) => {
        const text = this.texts.get(name + path);
        await this.holding?.promise;
        return text === undefined ? undefined : new Response(text);
      },
    });
  }

  delete(name: string) {
    const paths = [...this.texts.keys()].filter((path) => path.startsWith(`${name}/`));
    paths.forEach((path) => this.texts.delete(path));
    return Promise.resolve(paths.length > 0);
  }

  hold() {
    this.holding = Promise.withResolvers();
  }

  release() {
    this.holding?.resolve();
  }

  replaceText(from: string, to: string) {
    for (const [path, text] of this.texts) {
      this.texts.set(path, text.replaceAll(from, to));
    }
  }
}
