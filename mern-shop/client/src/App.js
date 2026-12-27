import { useEffect, useState } from 'react';

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
};

export default function App() {
  const [page, setPage] = useState('shop');
  const [user, setUser] = useState(() => load('user', null));
  const [cart, setCart] = useState(() => load('cart', []));
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => localStorage.setItem('user', JSON.stringify(user)), [user]);
  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);

  async function api(url, method = 'GET', body) {
    const res = await fetch('/api' + url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user?.token}` },
      body: body && JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({ error: 'Server unavailable' }));
    if (res.status === 401) setUser(null);
    if (!res.ok) { setMsg(data.error); throw new Error(data.error); }
    setMsg('');
    return data;
  }

  const refresh = () => api('/products?q=' + encodeURIComponent(q)).then(setProducts).catch(() => {});
  useEffect(() => { refresh(); }, [q, page]); // eslint-disable-line
  useEffect(() => {
    if (page === 'orders' && user) api('/orders').then(setOrders).catch(() => {});
  }, [page, user]); // eslint-disable-line

  const setQty = (p, qty) => setCart(c => {
    const rest = c.filter(i => i.id !== p.id);
    if (qty < 1) return rest;
    return c.some(i => i.id === p.id) ? c.map(i => i.id === p.id ? { ...i, qty } : i) : [...rest, { ...p, qty }];
  });
  const add = p => setQty({ id: p._id, name: p.name, price: p.price },
    (cart.find(i => i.id === p._id)?.qty || 0) + 1);
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

  // Reads a form into an object, then runs the action
  const submit = action => async e => {
    e.preventDefault();
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    try { await action(data, e.nativeEvent.submitter?.value); form.reset(); } catch {}
  };

  const signIn = submit(async (data, mode) => {
    setUser(await api('/' + mode, 'POST', data));
    setPage('shop');
  });
  const checkout = submit(async ({ address }) => {
    await api('/orders', 'POST', { address, items: cart });
    setCart([]);
    setPage('orders');
  });
  const addProduct = submit(async data => { await api('/products', 'POST', data); refresh(); });
  const remove = id => api('/products/' + id, 'DELETE').then(refresh).catch(() => {});

  return (
    <>
      <header>
        <h1>Corner Shop</h1>
        <nav>
          <button onClick={() => setPage('shop')}>Shop</button>
          <button onClick={() => setPage('cart')}>Cart ({cart.reduce((s, i) => s + i.qty, 0)})</button>
          {user ? <>
            <button onClick={() => setPage('orders')}>My orders</button>
            <button onClick={() => { setUser(null); setPage('shop'); }}>Log out</button>
          </> : <button onClick={() => setPage('login')}>Log in</button>}
        </nav>
      </header>
      <main>
        {msg && <p role="alert">{msg}</p>}

        {page === 'shop' && <>
          <input placeholder="Search products" value={q} onChange={e => setQ(e.target.value)} />
          {user?.isAdmin && <form onSubmit={addProduct}>
            <input name="name" placeholder="Name" required />
            <input name="price" type="number" step="0.01" min="0" placeholder="Price" required />
            <input name="stock" type="number" min="0" placeholder="Stock" required />
            <input name="image" placeholder="Image URL" />
            <input name="description" placeholder="Description" />
            <button>Add product</button>
          </form>}
          <div className="grid">
            {products.map(p => <article key={p._id}>
              {p.image && <img src={p.image} alt={p.name} />}
              <h2>{p.name}</h2>
              <p>{p.description}</p>
              <strong>${p.price.toFixed(2)}</strong>
              <button disabled={!p.stock} onClick={() => add(p)}>{p.stock ? 'Add to cart' : 'Sold out'}</button>
              {user?.isAdmin && <button onClick={() => remove(p._id)}>Delete</button>}
            </article>)}
          </div>
          {!products.length && <p>No products found.</p>}
        </>}

        {page === 'cart' && <>
          {cart.map(i => <div className="row" key={i.id}>
            <span>{i.name}</span>
            <button aria-label="Remove one" onClick={() => setQty(i, i.qty - 1)}>−</button>
            {i.qty}
            <button aria-label="Add one" onClick={() => setQty(i, i.qty + 1)}>+</button>
            <strong>${(i.price * i.qty).toFixed(2)}</strong>
          </div>)}
          {!cart.length ? <p>Your cart is empty.</p> : <>
            <h2>Total: ${total.toFixed(2)}</h2>
            {user ? <form onSubmit={checkout}>
              <input name="address" placeholder="Delivery address" required />
              <button>Place order (cash on delivery)</button>
            </form> : <button onClick={() => setPage('login')}>Log in to order</button>}
          </>}
        </>}

        {page === 'login' && <form onSubmit={signIn}>
          <input name="email" type="email" placeholder="Email" required />
          <input name="password" type="password" placeholder="Password (8+ characters)" required />
          <button value="login">Log in</button>
          <button value="register">Create account</button>
        </form>}

        {page === 'orders' && (orders.length ? orders.map(o => <article key={o._id}>
          <h2>${o.total.toFixed(2)} on {new Date(o.createdAt).toLocaleDateString()}</h2>
          <p>{o.items.map(i => `${i.qty} × ${i.name}`).join(', ')}</p>
          <p>Delivering to {o.address}</p>
        </article>) : <p>No orders yet.</p>)}
      </main>
    </>
  );
}
