import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { FeatureFlags, Wishlist } from '@platform/shared-types';
import { wishlistItemInputSchema } from '@platform/validation';
import { AppError } from '../../errors/app-error.js';
import { requireAuth, requireFeature } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { ProductRepository } from '../products/products.repository.js';
import type { WishlistRepository } from './wishlist.repository.js';

export interface WishlistRouterDeps {
  wishlistRepo: WishlistRepository;
  productsRepo: ProductRepository;
  features: FeatureFlags;
  csrfMiddleware: RequestHandler;
}

export function createWishlistRouter(deps: WishlistRouterDeps): Router {
  const router = Router();
  router.use(requireFeature(deps.features, 'wishlist'));
  router.use(requireAuth);

  async function getOrEmpty(userId: string): Promise<Wishlist> {
    return (
      (await deps.wishlistRepo.findByUserId(userId)) ?? {
        id: 'empty',
        userId,
        items: [],
        updatedAt: new Date().toISOString(),
      }
    );
  }

  router.get('/', async (req, res, next) => {
    try {
      const wishlist = await getOrEmpty(req.auth!.userId);
      res.status(200).json({
        success: true,
        data: wishlist,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/items',
    deps.csrfMiddleware,
    validateRequest({ body: wishlistItemInputSchema }),
    async (req, res, next) => {
      try {
        const { productId, variantId } = req.body as { productId: string; variantId?: string };
        const product = await deps.productsRepo.findById(productId);
        if (!product || product.publicationStatus !== 'published' || product.status !== 'active') {
          throw AppError.notFound('Product is not available');
        }
        const current = await getOrEmpty(req.auth!.userId);
        const exists = current.items.some(
          (i) => i.productId === productId && i.variantId === variantId,
        );
        const nextItems = exists
          ? current.items
          : [...current.items, { productId, ...(variantId ? { variantId } : {}), addedAt: new Date().toISOString() }];
        const saved = await deps.wishlistRepo.save(req.auth!.userId, nextItems);
        res.status(200).json({
          success: true,
          data: saved,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/items/:productId',
    deps.csrfMiddleware,
    async (req, res, next) => {
      try {
        const productId = String(req.params.productId ?? '');
        const current = await getOrEmpty(req.auth!.userId);
        const nextItems = current.items.filter((i) => i.productId !== productId);
        const saved = await deps.wishlistRepo.save(req.auth!.userId, nextItems);
        res.status(200).json({
          success: true,
          data: saved,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
