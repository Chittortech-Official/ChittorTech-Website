import React from "react";
import Link from "next/link";
import {
  HARDWARE_HUB_META,
  HARDWARE_SERVICES,
  SERVICE_AREAS,
} from "@/lib/servicesConfig";
import { getOfficialWhatsAppUrl } from "@/lib/contactConfig";
import HardwareQuotationForm from "@/components/hardware/HardwareQuotationForm";

export const metadata = {
  title: HARDWARE_HUB_META.seoTitle,
  description: HARDWARE_HUB_META.seoDescription,
  alternates: {
    canonical: "https://chittortech.in/hardware-services",
  },
  openGraph: {
    title: HARDWARE_HUB_META.seoTitle,
    description: HARDWARE_HUB_META.seoDescription,
    url: "https://chittortech.in/hardware-services",
    siteName: "ChittorTech",
    locale: "en_IN",
    type: "website",
    images: [{ url: "/favicon.png", width: 512, height: 512, alt: "ChittorTech Hardware Services" }],
  },
  twitter: {
    card: "summary_large_image",
    title: HARDWARE_HUB_META.seoTitle,
    description: HARDWARE_HUB_META.seoDescription,
    images: ["/favicon.png"],
  },
};

export default function HardwareServicesPage() {
  const waUrl = getOfficialWhatsAppUrl(
    "Hello ChittorTech, I would like to enquire about your Hardware Services and IT infrastructure solutions."
  );

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://chittortech.in/" },
          { "@type": "ListItem", position: 2, name: "Hardware Services", item: "https://chittortech.in/hardware-services" },
        ],
      },
      {
        "@type": "Service",
        name: "ChittorTech Hardware Services",
        provider: {
          "@type": "Organization",
          name: "ChittorTech",
          url: "https://chittortech.in",
          telephone: "+91-7597451057",
        },
        serviceType: "IT Hardware & Infrastructure Solutions",
        areaServed: SERVICE_AREAS,
        description: HARDWARE_HUB_META.seoDescription,
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Hardware Services Portfolio",
          itemListElement: HARDWARE_SERVICES.map((s) => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: s.name,
              url: `https://chittortech.in${s.href}`,
              description: s.summary,
            },
          })),
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: HARDWARE_HUB_META.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />

      {/* Hero */}
      <section
        style={{
          background: "linear-gradient(135deg, #1e1b4b 0%, #291fbc 55%, #0e7490 100%)",
          padding: "84px 0 64px",
          color: "#fff",
        }}
      >
        <div className="container">
          <nav aria-label="breadcrumb" className="mb-3">
            <ol className="breadcrumb small mb-0" style={{ opacity: 0.85 }}>
              <li className="breadcrumb-item">
                <Link href="/" className="text-white text-decoration-none">Home</Link>
              </li>
              <li className="breadcrumb-item active text-info" aria-current="page">
                Hardware Services
              </li>
            </ol>
          </nav>

          <div className="row align-items-center g-4">
            <div className="col-lg-8">
              <span className="badge rounded-pill px-3 py-2 mb-3 fw-bold" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.22)", color: "#fff" }}>
                <i className="fa-solid fa-microchip me-2"></i>IT Infrastructure &amp; Hardware Vertical
              </span>
              <h1 style={{ color: "#ffffff", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 900, fontSize: "clamp(2rem, 4vw, 3.1rem)", lineHeight: 1.15 }}>
                {HARDWARE_HUB_META.heroH1}
              </h1>
              <p className="mt-3 mb-4" style={{ color: "rgba(255,255,255,0.88)", fontSize: "1.05rem", maxWidth: "680px", lineHeight: 1.7 }}>
                {HARDWARE_HUB_META.heroCopy}
              </p>
              <div className="d-flex flex-wrap gap-3">
                <a href="#hardware-quote" className="btn btn-light fw-bold px-4 py-2 rounded-3">
                  <i className="fa-solid fa-file-invoice me-2 text-primary"></i>{HARDWARE_HUB_META.primaryCta}
                </a>
                <a href="#hardware-portfolio" className="btn btn-outline-light fw-bold px-4 py-2 rounded-3">
                  {HARDWARE_HUB_META.secondaryCta}
                </a>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta-location="hardware_hub_hero"
                  className="btn btn-success fw-bold px-4 py-2 rounded-3"
                >
                  <i className="fa-brands fa-whatsapp me-2"></i>WhatsApp Enquiry
                </a>
              </div>
            </div>
            <div className="col-lg-4">
              <div className="p-4 rounded-4" style={{ background: "rgba(255,255,255,0.09)", border: "1px solid rgba(255,255,255,0.18)" }}>
                <div className="fw-bold mb-2 text-white">Enquiry-Based Delivery</div>
                <ul className="list-unstyled small mb-0 d-flex flex-column gap-2" style={{ color: "rgba(255,255,255,0.88)" }}>
                  <li><i className="fa-solid fa-check text-info me-2"></i>11 Dedicated Hardware Categories</li>
                  <li><i className="fa-solid fa-check text-info me-2"></i>Software &amp; Hardware Integration Ready</li>
                  <li><i className="fa-solid fa-check text-info me-2"></i>Tailored Quotations After Assessment</li>
                  <li><i className="fa-solid fa-check text-info me-2"></i>Chittorgarh, Rajasthan &amp; Project-Based Pan-India</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Introduction */}
      <section className="py-5 bg-white border-bottom">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-10">
              <h2 className="h3 fw-bold text-dark mb-3" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                {HARDWARE_HUB_META.introHeading}
              </h2>
              {HARDWARE_HUB_META.introParagraphs.map((p, i) => (
                <p key={i} className="text-secondary" style={{ lineHeight: 1.75, fontSize: "1rem" }}>
                  {p}
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 11 Categories Grid */}
      <section className="py-5" id="hardware-portfolio" style={{ background: "#f8fafc" }}>
        <div className="container py-2">
          <div className="text-center mb-5">
            <h2 className="fw-bold text-dark" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              Explore the hardware portfolio
            </h2>
            <p className="text-muted mx-auto" style={{ maxWidth: "660px" }}>
              Select any category below to inspect detailed offerings, business use cases, FAQs, and request a tailored quotation.
            </p>
          </div>

          <div className="row g-4">
            {HARDWARE_SERVICES.map((service) => (
              <div key={service.id} className="col-md-6 col-lg-4">
                <div className="card h-100 border-0 shadow-sm rounded-4 p-4 bg-white">
                  <div className="d-flex align-items-center gap-3 mb-3">
                    <div
                      className="d-flex align-items-center justify-content-center rounded-3 text-white flex-shrink-0"
                      style={{ width: "44px", height: "44px", background: service.color }}
                    >
                      <i className={`fa-solid ${service.icon}`}></i>
                    </div>
                    <h3 className="h6 fw-bold mb-0 text-dark">{service.shortName}</h3>
                  </div>
                  <p className="small text-muted flex-grow-1">{service.summary}</p>
                  <div className="d-flex align-items-center justify-content-between pt-2 border-top">
                    <Link href={service.href} className="small fw-bold text-decoration-none" style={{ color: service.color }}>
                      Explore Category <i className="fa-solid fa-arrow-right ms-1"></i>
                    </Link>
                    <span className="badge bg-light text-secondary border small">
                      {service.offerings.length} Services
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Solutions by Business Need Table */}
      <section className="py-5 bg-white">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-10">
              <h2 className="h4 fw-bold text-dark mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Solutions by business need
              </h2>
              <div className="table-responsive rounded-4 border shadow-sm">
                <table className="table table-hover mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th className="py-3 px-4">Your requirement</th>
                      <th className="py-3 px-4">Where to start</th>
                    </tr>
                  </thead>
                  <tbody>
                    {HARDWARE_HUB_META.solutionsByNeed.map((row) => (
                      <tr key={row.requirement}>
                        <td className="py-3 px-4 fw-medium text-dark">{row.requirement}</td>
                        <td className="py-3 px-4 text-secondary">{row.start}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* From Requirement to Implementation */}
      <section className="py-5" style={{ background: "#f8fafc" }}>
        <div className="container">
          <h2 className="h4 fw-bold text-dark text-center mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            From requirement to implementation
          </h2>
          <div className="row g-3 justify-content-center">
            {HARDWARE_HUB_META.implementationSteps.map((step) => (
              <div key={step.num} className="col-md-6 col-lg">
                <div className="bg-white border rounded-4 p-4 h-100 shadow-sm">
                  <span className="badge bg-primary-subtle text-primary fw-bold mb-2">{step.num}</span>
                  <h3 className="h6 fw-bold text-dark mb-2">{step.title}</h3>
                  <p className="small text-muted mb-0">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hardware and Software Planned Together */}
      <section className="py-5 bg-white border-top border-bottom">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-10">
              <div className="p-4 p-md-5 rounded-4 border" style={{ background: "#eff6ff" }}>
                <h2 className="h4 fw-bold text-dark mb-2" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  {HARDWARE_HUB_META.softwareIntegrationHeading}
                </h2>
                <p className="text-secondary mb-3" style={{ lineHeight: 1.7 }}>
                  {HARDWARE_HUB_META.softwareIntegrationCopy}
                </p>
                <div className="d-flex flex-wrap gap-2">
                  <Link href="/erp" className="btn btn-sm btn-outline-primary fw-semibold">ERP Solutions</Link>
                  <Link href="/crm" className="btn btn-sm btn-outline-primary fw-semibold">CRM Solutions</Link>
                  <Link href="/invoicing" className="btn btn-sm btn-outline-primary fw-semibold">Billing &amp; Invoicing</Link>
                  <Link href="/web-development-services" className="btn btn-sm btn-outline-primary fw-semibold">Web Development</Link>
                  <Link href="/android-application" className="btn btn-sm btn-outline-primary fw-semibold">Mobile Apps</Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-5" style={{ background: "#f8fafc" }}>
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <h2 className="h4 fw-bold text-dark mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Frequently asked questions
              </h2>
              <div className="d-flex flex-column gap-3">
                {HARDWARE_HUB_META.faqs.map((faq) => (
                  <details key={faq.q} className="bg-white border rounded-3 p-4">
                    <summary className="fw-bold text-dark" style={{ cursor: "pointer" }}>{faq.q}</summary>
                    <p className="small text-muted mb-0 mt-2">{faq.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA + Quotation Form */}
      <section className="py-5 bg-white">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <div className="text-center mb-4">
                <h2 className="h3 fw-bold text-dark" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  {HARDWARE_HUB_META.finalCtaHeading}
                </h2>
                <p className="text-muted">{HARDWARE_HUB_META.finalCtaCopy}</p>
              </div>
              <HardwareQuotationForm />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
