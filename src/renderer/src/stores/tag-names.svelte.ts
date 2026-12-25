/** Names of all tags, for suggestions while typing. */
class TagNames {
  all = $state.raw<string[]>([])

  async connect(): Promise<void> {
    window.whylight.on('dataChanged', ({ tables }) => {
      if (tables.includes('tags')) void this.load()
    })
    await this.load()
  }

  private async load(): Promise<void> {
    this.all = (await window.whylight.organize.tags()).map(({ name }) => name)
  }
}

export const tagNames = new TagNames()
