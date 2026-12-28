import { getPayload } from "payload";
import configPromise from "@payload-config";
import type { ProductReview } from "@/payload-types";

export const getProductReviews = async (productId: string, page: number = 1, limit: number = 100) => {
  const payload = await getPayload({ config: configPromise });
  const reviews = await payload.find({
    collection: "product-reviews",
    where: {
      product: {
        in: [productId],
      },
      status: {
        equals: "approved",
      },
    },
    page,
    limit,
    // Only what the page shows: the reviews go to the browser, and the local API would include the reviewer's email
    depth: 0,
    select: { author: true, rating: true, title: true, content: true, verified: true, createdAt: true },
  });
  return reviews.docs as unknown as ProductReview[];
};