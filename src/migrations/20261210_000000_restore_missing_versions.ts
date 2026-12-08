import type { MigrateDownArgs, MigrateUpArgs } from "@payloadcms/db-mongodb";

// The admin lists anything with drafts (products, pages, posts, ...) from its versions, not from the documents
// themselves. A store whose content was copied without its versions (stores made from a theme's sample content)
// showed "No Results" in those lists while the shop showed everything. This gives every document that has no
// version yet one version: its current content, as the latest. Documents that have versions are left alone.
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  const adapter = payload.db as any;
  for (const collection of payload.config.collections) {
    if (!collection.versions || !adapter.versions?.[collection.slug]) continue;
    const versioned = new Set((await adapter.versions[collection.slug].distinct("parent")).map(String));
    let restored = 0;
    // Each version holds its document exactly as stored, every language included, in the shape Payload saves:
    // { parent, version, latest, autosave, createdAt, updatedAt }. Written with the driver, not through Payload's
    // validation, so a document saved before a field became translated keeps its content as it is.
    const versions = adapter.versions[collection.slug].collection;
    let batch: any[] = [];
    const cursor = adapter.collections[collection.slug].collection.find({});
    for await (const doc of cursor as AsyncIterable<any>) {
      if (versioned.has(String(doc._id))) continue;
      const { _id, __v, ...version } = doc;
      const stamp = doc.updatedAt || doc.createdAt || new Date();
      batch.push({ parent: _id, version, latest: true, autosave: false, createdAt: doc.createdAt || stamp, updatedAt: stamp });
      if (batch.length === 200) {
        await versions.insertMany(batch);
        restored += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await versions.insertMany(batch);
      restored += batch.length;
    }
    if (restored) payload.logger.info(`Restored the latest version of ${restored} ${collection.slug}`);
  }
}

// Nothing to undo: the versions hold the documents' own content
export async function down(_: MigrateDownArgs): Promise<void> {}
