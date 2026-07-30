'use client';

import { useState, useEffect } from 'react';
import { productService, Product } from '@/entities/product';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';
import { AddProductModal } from './AddProductModal';
import { EditProductModal } from './EditProductModal';
import { ProductInfoModal } from './ProductInfoModal';
import toast from 'react-hot-toast';
import { PencilIcon, TrashIcon, PlusIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@/shared/hooks/useTranslation';

const glassStyle = {
  backgroundColor: 'transparent',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  boxShadow: 'none',
} as const;

const glassCardStyle = {
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
  boxShadow: 'none',
} as const;

const glassHandlers = {
  onMouseDown: (e: React.MouseEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onMouseUp: (e: React.MouseEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
  onTouchStart: (e: React.TouchEvent) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(103, 0, 230, 0.8)'; },
  onTouchEnd: (e: React.TouchEvent) => { const t = e.currentTarget as HTMLElement; setTimeout(() => { if (t) t.style.boxShadow = 'none'; }, 1000); },
};

export function ProductsList() {
  const { t } = useTranslation();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await productService.getMyProducts();
      // Ensure all products have id field
      const productsWithId = data.map((p: any) => ({
        ...p,
        id: p.id || p._id?.toString() || String(p._id),
      }));
      setProducts(productsWithId);
    } catch (error: any) {
      toast.error(error.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this product?')) {
      return;
    }

    try {
      await productService.deleteProduct(id);
      toast.success('Product deleted successfully');
      loadProducts();
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete product');
    }
  };

  const handleToggleActive = async (product: Product) => {
    try {
      await productService.updateProduct(product.id, {
        isActive: !product.isActive,
      });
      toast.success(`Product ${!product.isActive ? 'enabled' : 'disabled'} successfully`);
      loadProducts();
    } catch (error: any) {
      toast.error(error.message || 'Failed to update product');
    }
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white/40"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">My Products</h2>
          <p className="text-sm text-white/70 mt-1">
            {t('servers.manageAdvertisingProducts')}
          </p>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center justify-center px-3 h-8 rounded-2xl transition-all duration-200 hover:scale-105 active:scale-90 overflow-hidden whitespace-nowrap"
          style={glassStyle}
          {...glassHandlers}
        >
          <PlusIcon className="w-4 h-4 mr-1.5 text-white" />
          <span className="text-sm font-medium text-white">Add Product</span>
        </button>
      </div>

      {products.length === 0 ? (
        <div className="text-center py-12 rounded-2xl" style={glassCardStyle}>
          <p className="text-white/70">No products yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((product) => (
            <div
              key={product.id}
              onClick={() => setViewingProduct(product)}
              className="rounded-2xl p-4 cursor-pointer transition-all duration-200 hover:border-white/25 flex flex-col h-full"
              style={glassCardStyle}
            >
              <div className="flex items-start justify-between mb-2 gap-2">
                {(product.brandLogoUrl || product.productImageUrl) && (
                  <div className="flex gap-1 shrink-0">
                    {product.brandLogoUrl && (
                      <img
                        src={product.brandLogoUrl.startsWith('http') ? product.brandLogoUrl : `${getApiBaseUrl()}${product.brandLogoUrl}`}
                        alt="Logo"
                        className="w-10 h-10 object-cover rounded-xl border border-white/20"
                      />
                    )}
                    {product.productImageUrl && (
                      <img
                        src={product.productImageUrl.startsWith('http') ? product.productImageUrl : `${getApiBaseUrl()}${product.productImageUrl}`}
                        alt="Product"
                        className="w-10 h-10 object-cover rounded-xl border border-white/20"
                      />
                    )}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-white">
                      {product.brandName} {product.productName}
                    </h3>
                    {product.isActive && (
                      <span className="px-2 py-0.5 text-xs rounded-xl border border-green-500/40 text-green-400">
                        Active
                      </span>
                    )}
                    {!product.isActive && (
                      <span className="px-2 py-0.5 text-xs rounded-xl border border-white/20 text-white/60">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-white/70 line-clamp-2">
                    {product.visualDescription}
                  </p>
                </div>
              </div>

              {product.keywords && product.keywords.length > 0 && (
                <div className="mb-3">
                  <div className="flex flex-wrap gap-1">
                    {product.keywords.slice(0, 3).map((keyword, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 text-xs rounded-xl border border-white/20 text-white/80"
                      >
                        {keyword}
                      </span>
                    ))}
                    {product.keywords.length > 3 && (
                      <span className="px-2 py-0.5 text-xs text-white/50">
                        +{product.keywords.length - 3}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-auto pt-3 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
                <span className="capitalize">{product.category || 'Uncategorized'}</span>
                {product.usageCount !== undefined && product.usageCount > 0 && (
                  <span>{product.usageCount} use{product.usageCount !== 1 ? 's' : ''}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <AddProductModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={() => {
          loadProducts();
        }}
      />

      {editingProduct && (
        <EditProductModal
          isOpen={!!editingProduct}
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
          onSuccess={() => {
            loadProducts();
            setEditingProduct(null);
          }}
        />
      )}

      {viewingProduct && (
        <ProductInfoModal
          isOpen={!!viewingProduct}
          product={viewingProduct}
          onClose={() => setViewingProduct(null)}
          onProductUpdated={() => {
            loadProducts();
            setViewingProduct(null);
          }}
        />
      )}
    </div>
  );
}

