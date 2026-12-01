import seo from '../data/seo.json';
import Button from '../components/Button/Button';
import { MessageSquareShareIcon } from '../assets/icons/MessageSquareShare';

const Work = () => {
  return (
    <>
      <title>{seo.pages['/work'].title}</title>
      <meta name="description" content={seo.pages['/work'].description} />
      <section id="work">
        <h2>My work</h2>
        <p className="font-size-1-2">
          Each project here comes with the story behind the music: what the film
          needed, the sounds I chose to answer it, and the scenes I scored.
        </p>
        <p>Pick a project from the list to see how it was made.</p>
        <div className="font-size-1-5 flex gap-1 mt-1">
          <Button href="/contact" icon={<MessageSquareShareIcon size={20} />}>
            Get in touch
          </Button>
        </div>
      </section>
    </>
  );
};

export default Work;
