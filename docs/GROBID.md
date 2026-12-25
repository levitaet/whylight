# Better titles for hard PDFs with GROBID

Whylight finds most papers through free services such as Crossref. For the rest, it can ask
[GROBID](https://grobid.readthedocs.io), a program that reads the title, authors and abstract from the layout
of a PDF. It is optional, and off until you set its address.

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
2. Start GROBID. The first time, this downloads about 500 MB.

   ```
   docker run --rm --init -p 127.0.0.1:8070:8070 lfoppiano/grobid:0.9.0-crf
   ```

   `127.0.0.1` keeps it reachable from your own computer only.

3. In Whylight, open **Settings**, set **GROBID address** to `http://localhost:8070`, and press **Test
   connection**. GROBID needs up to a minute to start.
4. On papers without metadata, choose **Look up** again.

Whylight asks GROBID only when the free lookups find no certain match. It first uses the DOI or title that
GROBID read to look the paper up again, and keeps GROBID's own answer only when its title is really printed on
the first page. The PDF goes to the address you set and nowhere else, so use your own computer or a server you
trust. Scans without a text layer need OCR first.
