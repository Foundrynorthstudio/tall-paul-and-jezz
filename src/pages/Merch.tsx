import { useState } from "react";
import { formatPrice, merch, type MerchItem } from "../data/merch";
import type { BagLine } from "../storage";

export default function MerchPage({
  bag,
  setBag,
}: {
  bag: BagLine[];
  setBag: (value: BagLine[] | ((current: BagLine[]) => BagLine[])) => void;
}) {
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [merchError, setMerchError] = useState("");
  const total = bag.reduce((sum, line) => {
    const item = merch.find((entry) => entry.id === line.merchId);
    return sum + (item ? item.price * line.qty : 0);
  }, 0);

  function addToBag(item: MerchItem) {
    const size = item.sizes ? sizes[item.id] ?? "" : null;
    if (item.sizes && !size) {
      setMerchError(`Pick a size for the ${item.name.toLowerCase()}.`);
      return;
    }
    setMerchError("");
    setBag((current) => {
      const index = current.findIndex((line) => line.merchId === item.id && line.size === size);
      if (index === -1) return [...current, { merchId: item.id, qty: 1, size }];
      return current.map((line, i) =>
        i === index ? { ...line, qty: Math.min(6, line.qty + 1) } : line,
      );
    });
  }

  function changeQty(index: number, delta: number) {
    setBag((current) =>
      current.flatMap((line, i) => {
        if (i !== index) return [line];
        const qty = line.qty + delta;
        if (qty < 1) return [];
        return [{ ...line, qty: Math.min(6, qty) }];
      }),
    );
  }

  return (
    <section className="block">
      <div className="wrap">
        <div className="section-head-row">
          <div>
            <p className="kicker">Prints &amp; Clothes · Lookbook</p>
            <h1 className="section-title">Merch</h1>
          </div>
          <p className="mono-meta">
            GBP · {bag.reduce((sum, l) => sum + l.qty, 0)} IN BAG{total > 0 ? ` · ${formatPrice(total)}` : ""}
          </p>
        </div>
        <p className="lede">
          Tour posters, silhouette tees, and heavyweight studio fleece. Prices in pounds — the till is not
          taking payment yet and your bag stays in this browser.
        </p>
        {merchError ? (
          <p className="form-error" role="alert">
            {merchError}
          </p>
        ) : null}

        <div className="merch-grid">
          {merch.map((item) => (
            <Product
              key={item.id}
              item={item}
              size={sizes[item.id] ?? ""}
              onSize={(size) => {
                setSizes((current) => ({ ...current, [item.id]: size }));
                setMerchError("");
              }}
              onAdd={() => addToBag(item)}
            />
          ))}
        </div>

        <Bag bag={bag} total={total} onQty={changeQty} />
      </div>
    </section>
  );
}

function Product({
  item,
  size,
  onSize,
  onAdd,
}: {
  item: MerchItem;
  size: string;
  onSize: (size: string) => void;
  onAdd: () => void;
}) {
  return (
    <article className="product">
      <div className="product-media">
        {item.image ? (
          <img src={item.image} alt="" />
        ) : (
          <div className="tee-print">
            <img src="/brand/logo-mark.jpg" alt="" />
          </div>
        )}
      </div>
      <div className="product-body">
        <div className="product-head">
          <h3>{item.name}</h3>
          <span className="price">{formatPrice(item.price)}</span>
        </div>
        <p className="product-detail">{item.detail}</p>
        {item.sizes ? (
          <div className="product-sizes">
            <span className="size-label" id={`${item.id}-size`}>
              Size
            </span>
            <div className="choice-row" role="group" aria-labelledby={`${item.id}-size`}>
              {item.sizes.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={size === option ? "is-on" : ""}
                  aria-pressed={size === option}
                  onClick={() => onSize(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="mono-meta">ONE SIZE · PRINT</p>
        )}
        <button className="btn-pill is-primary is-full" type="button" onClick={onAdd}>
          Add to bag
        </button>
      </div>
    </article>
  );
}

function Bag({
  bag,
  total,
  onQty,
}: {
  bag: BagLine[];
  total: number;
  onQty: (index: number, delta: number) => void;
}) {
  return (
    <div className="bag merch-bag" aria-live="polite">
      <div className="bag-head">
        <h3>Bag</h3>
        <span className="mono-meta">{bag.length > 0 ? formatPrice(total) : "£0"}</span>
      </div>
      {bag.length === 0 ? (
        <p className="fine">Nothing in the bag yet.</p>
      ) : (
        bag.map((line, index) => {
          const item = merch.find((entry) => entry.id === line.merchId);
          if (!item) return null;
          return (
            <div className="bag-line" key={`${line.merchId}-${line.size ?? "one"}`}>
              <div>
                <strong>
                  {item.name}
                  {line.size ? ` · ${line.size}` : ""}
                </strong>
                <span className="fine">{formatPrice(item.price * line.qty)}</span>
              </div>
              <div className="qty-ctl">
                <button type="button" onClick={() => onQty(index, -1)} aria-label={`Fewer ${item.name}`}>
                  −
                </button>
                <span>{line.qty}</span>
                <button type="button" onClick={() => onQty(index, 1)} aria-label={`More ${item.name}`}>
                  +
                </button>
              </div>
              <button className="text-btn" type="button" onClick={() => onQty(index, -line.qty)}>
                Remove
              </button>
            </div>
          );
        })
      )}
      <p className="fine">Held in this browser. Nothing is charged.</p>
    </div>
  );
}
