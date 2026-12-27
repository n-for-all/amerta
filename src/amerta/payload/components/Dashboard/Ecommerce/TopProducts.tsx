"use client";

import React from "react";
import { Package } from "lucide-react";
import styles from "./index.module.scss";
import { formatPrice, useAdminText } from "./Dashboard";
import { Currency } from "@/payload-types";

type Props = {
  products: { name: string; revenue: number; quantity: number }[];
  currency: Currency | null;
};

export const TopProducts: React.FC<Props> = ({ products, currency }) => {
  const { tr } = useAdminText();
  return (
    <div className={styles.statCard}>
      <div className={styles.cardHeader}>
        <span className={styles.cardTitle}>{tr("dash_topProducts")}</span>
        <Package className={styles.iconTiny} />
      </div>

      <div className={styles.productList}>
        {products.length === 0 ? (
          <div className={styles.emptyState}>{tr("dash_noSales")}</div>
        ) : (
          products.map((product, index) => (
            <div key={index} className={styles.productRow}>
              <div className={styles.productInfo}>
                <span className={styles.rank}>#{index + 1}</span>
                <span className={styles.productName}>{product.name}</span>
              </div>
              <div className={styles.productStats}>
                <span className={styles.productRevenue}>{formatPrice(product.revenue, currency)}</span>
                <span className={styles.productQty}>{tr("dash_sold", { count: product.quantity })}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
