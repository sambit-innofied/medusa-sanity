// src/modules/sanity/service.ts
import { Logger } from "@medusajs/framework/types";
import { ProductDTO } from "@medusajs/framework/types";
import createClient, {
  SanityClient,
  FirstDocumentMutationOptions,
} from "@sanity/client";

const SyncDocumentTypes = {
  PRODUCT: "product",
} as const;
type SyncDocumentTypes =
  (typeof SyncDocumentTypes)[keyof typeof SyncDocumentTypes];

type ModuleOptions = {
  api_token: string;
  project_id: string;
  api_version: string;
  dataset: "production" | "development";
  type_map?: Record<SyncDocumentTypes, string>;
  studio_url?: string;
};

type SyncDocumentInputs<T> = T extends "product" ? ProductDTO : never;
type TransformationMap<T> = Record<
  SyncDocumentTypes,
  (data: SyncDocumentInputs<T>) => any
>;

type InjectedDependencies = {
  logger: Logger;
};

class SanityModuleService {
  private client: SanityClient;
  private studioUrl?: string;
  private logger: Logger;

  private typeMap: Record<SyncDocumentTypes, string>;
  private createTransformationMap: TransformationMap<SyncDocumentTypes>;
  private updateTransformationMap: TransformationMap<SyncDocumentTypes>;

  constructor({ logger }: InjectedDependencies, options: ModuleOptions) {
    this.client = createClient({
      projectId: options.project_id,
      apiVersion: options.api_version,
      dataset: options.dataset,
      token: options.api_token,
      useCdn: false,
    });

    this.logger = logger;
    this.logger.info("Connected to Sanity");

    this.studioUrl = options.studio_url;

    // Default mapping, can be overridden by options.type_map
    this.typeMap = Object.assign(
      {},
      {
        [SyncDocumentTypes.PRODUCT]: "product",
      },
      options.type_map || {}
    );

    // Initialize transformation maps
    this.createTransformationMap = {
      [SyncDocumentTypes.PRODUCT]: this.transformProductForCreate,
    };

    this.updateTransformationMap = {
      [SyncDocumentTypes.PRODUCT]: this.transformProductForUpdate,
    };
  }

  private transformProductForCreate = (product: ProductDTO) => {
    return {
      _type: this.typeMap[SyncDocumentTypes.PRODUCT],
      _id: product.id,
      title: product.title,
      specs: [
        {
          _key: product.id,
          _type: "spec",
          title: product.title,
          lang: "en",
        },
      ],
      // add other fields you want to store in Sanity, e.g. description, images, etc.
      // description: product.description,
      // images: product.images?.map(img => ({ _type: "image", asset: { _ref: img.id } })),
    };
  };

  private transformProductForUpdate = (product: ProductDTO) => {
    return {
      set: {
        title: product.title,
        // set additional fields to update:
        // description: product.description,
      },
    };
  };

  // Create or update a document (upsert)
  async upsertSyncDocument<T extends SyncDocumentTypes>(
    type: T,
    data: SyncDocumentInputs<T>
  ) {
    // attempt to get the document; if exists -> update, otherwise create
    const existing = await this.client.getDocument(data.id);
    if (existing) {
      return await this.updateSyncDocument(type, data);
    }
    return await this.createSyncDocument(type, data);
  }

  // Create a document using the create-transformation
  async createSyncDocument<T extends SyncDocumentTypes>(
    type: T,
    data: SyncDocumentInputs<T>,
    options?: FirstDocumentMutationOptions
  ) {
    const doc = this.createTransformationMap[type](data);
    return await this.client.create(doc, options);
  }

  // Update a document using the update-transformation
  async updateSyncDocument<T extends SyncDocumentTypes>(
    type: T,
    data: SyncDocumentInputs<T>
  ) {
    const operations = this.updateTransformationMap[type](data);
    // Patch by id and commit
    return await this.client.patch(data.id, operations).commit();
  }

  // Retrieve a document by its id
  async retrieve(id: string) {
    return this.client.getDocument(id);
  }

  // Delete a document by id
  async delete(id: string) {
    return this.client.delete(id);
  }

  // Update arbitrary fields of a document by id
  async update(id: string, data: any) {
    return await this.client.patch(id, { set: data }).commit();
  }

  // List documents for a given type, optionally filtered by an array of ids
  async list(type: SyncDocumentTypes, ids?: string[]) {
    const sanityType = this.typeMap[type];
    if (!sanityType) {
      return [];
    }

    // If ids are provided, fetch by _id in ids, otherwise fetch all documents of that type.
    if (ids && ids.length > 0) {
      const query = `*[_type == $type && _id in $ids]`;
      return this.client.fetch(query, { type: sanityType, ids });
    }

    const query = `*[_type == $type]`;
    return this.client.fetch(query, { type: sanityType });
  }

  getStudioUrl() {
    return this.studioUrl;
  }

  async getStudioLink(
    type: string,
    id: string,
    config: { explicit_type?: boolean } = {}
  ) {
    const resolvedType = config.explicit_type ? type : this.typeMap[type];
    if (!this.studioUrl) {
      throw new Error("No studio URL provided");
    }
    return `${this.studioUrl}/structure/${resolvedType};${id}`;
  }
}

export default SanityModuleService;
