import { InstagramIcon } from '../assets/icons/Instagram';
import { MailIcon } from '../assets/icons/Mail';

import seo from '../data/seo.json';
import { CONTACT_EMAIL } from '../data/contact';
import eileen_piano2 from '../assets/images/photos/eileen-piano2.webp';

import './contact.css';

const Contact = () => {
  return (
    <>
      <title>{seo.pages['/contact'].title}</title>
      <meta name="description" content={seo.pages['/contact'].description} />
      <section id="contact">
        <figure className="header-image image-border overlay">
          <img
            src={eileen_piano2}
            sizes="(max-width: 768px) 100vw, 400px"
            fetchPriority="high"
            width="400"
            height="301"
            loading="eager"
            alt="Eileen playing piano at home"
          />
        </figure>
        <h2>Let&apos;s make something</h2>
        <p className="font-size-1-2">
          If you&rsquo;re working on a short film, documentary or indie game
          that needs music, I would love to hear about it.
        </p>
        <div className="contact-link">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="flex gap-0-5 items-center"
          >
            <MailIcon />
            <mark className="highlight">{CONTACT_EMAIL}</mark>
          </a>
        </div>
        <div className="contact-link">
          <a
            href="https://www.instagram.com/eileenkolster/"
            className="flex gap-0-5 items-center"
            target="_blank"
            rel="noopener noreferrer"
          >
            <InstagramIcon />
            <mark className="highlight">@eileenkolster</mark>
          </a>
        </div>
      </section>
    </>
  );
};

export default Contact;
