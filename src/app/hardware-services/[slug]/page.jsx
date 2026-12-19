import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  HARDWARE_SERVICES,
  SERVICE_AREAS,
  getHardwareServiceBySlug,
} from "@/lib/servicesConfig";
import { getOfficialWhatsAppUrl } from "@/lib/contactConfig";
import HardwareQuotationForm from "@/components/hardware/HardwareQuotationForm";

export const dynamicParams = false;

export async function generateStaticParams() {
  return HARDWARE_SERVICES.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const service = getHardwareServiceBySlug(slug);
  if (!service) return {};

  const title = service.metaTitle || `${service.name} | ChittorTech Hardware Services`;
  const description = service.metaDescription || service.summary;
  const url = `https://chittortech.in${service.href}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "ChittorTech",
      locale: "en_IN",
      type: "website",
      images: [{ url: "/favicon.png", width: 512, height: 512, alt: service.name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/favicon.png"],
    },
  };
}

export default async function HardwareCategoryPage({ params }) {
  const { slug } = await params;
  const service = getHardwareServiceBySlug(slug);
  if (!service) notFound();

  const waUrl = getOfficialWhatsAppUrl(service.whatsappMessage);
  const url = `https://chittortech.in${service.href}`;

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://chittortech.in/" },
          { "@type": "ListItem", position: 2, name: "Hardware Services", item: "https://chittortech.in/hardware-services" },
          { "@type": "ListItem", position: 3, name: service.name, item: url },
        ],
      },
      {
        "@type": "Service",
        name: service.name,
        serviceType: service.category,
        provider: {
          "@type": "Organization",
          name: "ChittorTech",
          url: "https://chittortech.in",
          telephone: "+91-7597451057",
        },
        areaServed: SERVICE_AREAS,
        description: service.metaDescription || service.description,
        url,
      },
      {
        "@type": "FAQPage",
        mainEntity: service.faqs.map((f) => ({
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
          padding: "76px 0 56px",
          color: "#fff",
        }}
      >
        <div className="container">
          <nav aria-label="breadcrumb" className="mb-3">
            <ol className="breadcrumb small mb-0" style={{ opacity: 0.85 }}>
              <li className="breadcrumb-item">
                <Link href="/" className="text-white text-decoration-none">Home</Link>
              </li>
              <li className="breadcrumb-item">
                <Link href="/hardware-services" className="text-white text-decoration-none">Hardware Services</Link>
              </li>
              <li className="breadcrumb-item active text-info" aria-current="page">
                {service.shortName}
              </li>
            </ol>
          </nav>

          <div className="row align-items-center g-4">
            <div className="col-lg-8">
              <span className="badge rounded-pill px-3 py-2 mb-3 fw-bold" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.22)", color: "#fff" }}>
                <i className={`fa-solid ${service.icon} me-2`}></i>Hardware Services
              </span>
              <h1 style={{ color: "#ffffff", fontFamily: "'Plus Jakarta Sans', sans-serif", fontWeight: 900, fontSize: "clamp(1.9rem, 3.6vw, 2.8rem)", lineHeight: 1.15 }}>
                {service.heroH1 || service.name}
              </h1>
              <p className="mt-3 mb-4" style={{ color: "rgba(255,255,255,0.88)", fontSize: "1.02rem", maxWidth: "680px", lineHeight: 1.7 }}>
                {service.heroCopy || service.description}
              </p>
              <div className="d-flex flex-wrap gap-3">
                <a href="#hardware-quote" className="btn btn-light fw-bold px-4 py-2 rounded-3">
                  <i className="fa-solid fa-file-invoice me-2 text-primary"></i>{service.ctaLabel || "Request a Quotation"}
                </a>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta-location={`hardware_category_${service.slug}`}
                  className="btn btn-success fw-bold px-4 py-2 rounded-3"
                >
                  <i className="fa-brands fa-whatsapp me-2"></i>WhatsApp Enquiry
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Introduction */}
      {service.introHeading && (
        <section className="py-5 bg-white border-bottom">
          <div className="container">
            <div className="row justify-content-center">
              <div className="col-lg-10">
                <h2 className="h3 fw-bold text-dark mb-3" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  {service.introHeading}
                </h2>
                {(service.introParagraphs || []).map((p, idx) => (
                  <p key={idx} className="text-secondary" style={{ lineHeight: 1.75 }}>
                    {p}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Detailed Equipment & Service Options */}
      {service.detailSections && service.detailSections.length > 0 && (
        <section className="py-5" style={{ background: "#f8fafc" }}>
          <div className="container">
            <h2 className="h4 fw-bold text-dark mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
              Capabilities &amp; Service Scope
            </h2>
            <div className="row g-4">
              {service.detailSections.map((sec) => (
                <div key={sec.title} className="col-md-6 col-lg-4">
                  <div className="bg-white border rounded-4 p-4 h-100 shadow-sm">
                    <h3 className="h6 fw-bold text-dark mb-2">{sec.title}</h3>
                    <p className="small text-secondary mb-0" style={{ lineHeight: 1.65 }}>
                      {sec.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Decision Table */}
      {service.decisionTable && (
        <section className="py-5 bg-white">
          <div className="container">
            <div className="row justify-content-center">
              <div className="col-lg-10">
                <h2 className="h4 fw-bold text-dark mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  {service.decisionTable.heading}
                </h2>
                <div className="table-responsive rounded-4 border shadow-sm">
                  <table className="table table-hover mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th className="py-3 px-4">{service.decisionTable.col1}</th>
                        <th className="py-3 px-4">{service.decisionTable.col2}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {service.decisionTable.rows.map(([col1, col2]) => (
                        <tr key={col1}>
                          <td className="py-3 px-4 fw-medium text-dark">{col1}</td>
                          <td className="py-3 px-4 text-secondary">{col2}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Workflow, Example Project & Handover */}
      <section className="py-5" style={{ background: "#f8fafc" }}>
        <div className="container">
          <div className="row g-4">
            {service.workflowText && (
              <div className="col-lg-6">
                <div className="bg-white border rounded-4 p-4 h-100 shadow-sm">
                  <h2 className="h5 fw-bold text-dark mb-2">{service.workflowHeading || "Proposed Approach"}</h2>
                  <p className="small text-secondary mb-0" style={{ lineHeight: 1.7 }}>
                    {service.workflowText}
                  </p>
                </div>
              </div>
            )}
            {(service.exampleText || service.handoverText) && (
              <div className="col-lg-6 d-flex flex-column gap-4">
                {service.exampleText && (
                  <div className="bg-white border rounded-4 p-4 shadow-sm">
                    <h2 className="h5 fw-bold text-dark mb-2">{service.exampleHeading || "Example Requirement"}</h2>
                    <p className="small text-secondary mb-0" style={{ lineHeight: 1.7 }}>
                      {service.exampleText}
                    </p>
                  </div>
                )}
                {service.handoverText && (
                  <div className="bg-white border rounded-4 p-4 shadow-sm">
                    <h2 className="h5 fw-bold text-dark mb-2">{service.handoverHeading || "Scoped Handover"}</h2>
                    <p className="small text-secondary mb-0" style={{ lineHeight: 1.7 }}>
                      {service.handoverText}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Related Links */}
          <div className="mt-4 bg-white border rounded-4 p-4 shadow-sm">
            <h2 className="h6 fw-bold text-dark mb-3">Related Services</h2>
            <div className="d-flex flex-wrap gap-3">
              {service.relatedServices.map((rel) => (
                <Link key={rel.href} href={rel.href} className="btn btn-sm btn-outline-primary fw-semibold">
                  {rel.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-5 bg-white">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <h2 className="h4 fw-bold text-dark mb-4" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Frequently asked questions
              </h2>
              <div className="d-flex flex-column gap-3">
                {service.faqs.map((faq) => (
                  <details key={faq.q} className="bg-light border rounded-3 p-4">
                    <summary className="fw-bold text-dark" style={{ cursor: "pointer" }}>{faq.q}</summary>
                    <p className="small text-muted mb-0 mt-2">{faq.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quotation Form */}
      <section className="py-5" style={{ background: "#f8fafc" }}>
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              {service.finalCtaCopy && (
                <p className="text-center text-secondary small mb-3 fw-medium">{service.finalCtaCopy}</p>
              )}
              <HardwareQuotationForm defaultCategory={service.name} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
