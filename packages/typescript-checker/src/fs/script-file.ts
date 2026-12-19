import ts from 'typescript';
import { Mutant, Position } from '@stryker-mutator/api/core';

export class ScriptFile {
  private readonly originalContent: string;
  private sourceFile: ts.SourceFile | undefined;
  constructor(
    public content: string,
    public fileName: string,
    public modifiedTime = new Date(),
  ) {
    this.originalContent = content;
  }

  public write(content: string): void {
    this.content = content;
    this.touch();
  }

  private readonly watchers = new Set<ts.FileWatcherCallback>();

  public watch(callback: ts.FileWatcherCallback): ts.FileWatcher {
    // Each registration has its own lifecycle, even if callbacks are identical.
    const watcher: ts.FileWatcherCallback = (...args) => callback(...args);
    this.watchers.add(watcher);
    return {
      close: () => {
        this.watchers.delete(watcher);
      },
    };
  }

  public mutate(mutant: Pick<Mutant, 'location' | 'replacement'>): void {
    this.guardMutationIsWatched();

    const start = this.getOffset(mutant.location.start);
    const end = this.getOffset(mutant.location.end);
    this.content = `${this.originalContent.substr(0, start)}${mutant.replacement}${this.originalContent.substr(end)}`;
    this.touch();
  }

  private getOffset(pos: Position): number {
    if (!this.sourceFile) {
      this.sourceFile = ts.createSourceFile(
        this.fileName,
        this.content,
        ts.ScriptTarget.Latest,
        false,
        undefined,
      );
    }
    return this.sourceFile.getPositionOfLineAndCharacter(pos.line, pos.column);
  }

  public resetMutant(): void {
    this.guardMutationIsWatched();
    this.content = this.originalContent;
    this.touch();
  }

  private guardMutationIsWatched() {
    if (!this.watchers.size) {
      throw new Error(
        `Tried to check file "${this.fileName}" (which is part of your typescript project), but no watcher is registered for it. Changes would go unnoticed. This probably means that you need to expand the files that are included in your project.`,
      );
    }
  }

  public touch(modifiedTime = new Date()): void {
    this.modifiedTime = modifiedTime;
    for (const watcher of this.watchers) {
      watcher(this.fileName, ts.FileWatcherEventKind.Changed);
    }
  }
}
