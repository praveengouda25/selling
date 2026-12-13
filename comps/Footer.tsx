import Link from "next/link";

export const Footer = () => (
  <footer className="site-footer">
    <div className="footer-grid">
      <div>
        <div className="footer-brand"><img className="footer-logo" src="/v9-properties-logo.jpeg" alt="V9 Properties" /></div>
        <p>Your Property Journey. Our Priority.</p>
      </div>
      <div><h3>Quick Links</h3><Link href="/about">About Us</Link><Link href="/properties">Properties</Link><Link href="/sell-property">Sell Property</Link></div>
      <div><h3>Our Services</h3><Link href="/services">Buying &amp; Selling</Link><Link href="/services/documentation">Documentation</Link><Link href="/services/consultation">Consultation</Link><Link href="/services/legal-guidance">Legal Guidance</Link></div>
      <div><h3>Contact</h3><p>No. 34, Mahalakshmi Layout, 1st Stage, Varuna, Mysore, Karnataka</p><a href="tel:+916366915069">+91 63669 15069</a><a href="mailto:v9propertiesmysuru@gmail.com">v9propertiesmysuru@gmail.com</a></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} V9 Properties</span><div><Link href="/privacy-policy">Privacy Policy</Link><Link href="/terms-and-conditions">Terms &amp; Conditions</Link></div></div>
  </footer>
);
