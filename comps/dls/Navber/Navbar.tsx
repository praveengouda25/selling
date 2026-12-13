import Link from "next/link";
import { useState } from "react";
import { MdMenu, MdClose, MdPhone } from "react-icons/md";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const links = [
    ["Home", "/"],
    ["About", "/about"],
    ["Properties", "/properties"],
    ["Sell Property", "/sell-property"],
    ["Services", "/services"],
    ["Contact", "/contact"],
    ["Admin", "/admin/login"],
  ];

  return (
    <header className="site-header">
      <div className="nav-shell">
        <Link href="/" className="brand" aria-label="V9 Properties home">
          <img className="brand-logo" src="/v9-properties-logo.jpeg" alt="V9 Properties" />
        </Link>
        <nav className={open ? "nav-links is-open" : "nav-links"} aria-label="Main navigation">
          {links.map(([label, href]) => (
            <Link key={href} href={href} onClick={() => setOpen(false)}>{label}</Link>
          ))}
        </nav>
        <a className="nav-phone" href="tel:+916366915069"><MdPhone /> <span>+91 63669 15069</span></a>
        <button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu">
          {open ? <MdClose /> : <MdMenu />}
        </button>
      </div>
    </header>
  );
};

export default Navbar;
