"use client";

import React from "react";
import styles from "./index.module.scss";
import { formatPrice } from "./Dashboard";
import { Currency } from "@/payload-types";

type Props = {
  products: { name: string; revenue: number; quantity: number }[];
  currency: Currency | null;
};

/** Best-selling products of the period, as bars sized by their sales. */
export const TopProducts: React.FC<Props> = ({ products, currency }) => {
  const most = Math.max(...products.map((product) => product.revenue), 0);
  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>Total sales by product</h3>
      {products.length === 0 ? (
        <p className={styles.empty}>No sales in this period</p>
      ) : (
        <div className={styles.bars}>
          {products.map((product, index) => (
            <div key={index} className={styles.barRow}>
              <div className={styles.barLabel}>
                <span title={product.name}>{product.name}</span>
                <span className={styles.barMeta}>{product.quantity} sold</span>
              </div>
              <div className={styles.barTrack}>
                <div className={styles.bar} style={{ width: `${most ? Math.max(4, (product.revenue / most) * 100) : 0}%` }} />
                <span className={styles.barValue}>{formatPrice(product.revenue, currency)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
