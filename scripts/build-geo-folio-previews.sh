#!/bin/sh
# Compile the six shelf viewports and two low-bandwidth first-paint images.
# Requires ImageMagick 7 with WebP support. The reader uses the original maps.
set -eu
cd "$(dirname "$0")/../dist/assets/geoquest/editorial"
worlds=../assets/assets/book_worlds
city="$worlds/echo_city_deep_4k_redraw_v1_web.webp"

cover() {
    magick "$2" -crop "$3" +repage -thumbnail '960x>' -quality 93 "book-$1.webp"
}

# Viewports from the V12 bookshelf, expressed in the source sheets' pixels.
cover narnia folios/narnia.webp 542x314+441+310
cover chasodei folios/chasodei.webp 1248x742+118+142
# The bridge marker uses a 1212 x 808 SVG coordinate system on a 4703 x 3135 sheet.
cover ankh_morpork folios/ankh-city.jpg 846x504+1832+601
cover echo_city "$city" 631x256+1400+1261
cover echo_world "$worlds/echo_world_4k_redraw_v1_web.webp" 1850x752+1970+2000
cover echo_kingdom "$worlds/echo_kingdom_4k_redraw_v1_web.webp" 1012x410+1504+1841

magick folios/ankh-city.jpg -thumbnail 1212x -quality 82 folios/ankh-overview.webp
magick "$city" -thumbnail 1280x -quality 82 folios/echo-overview.webp
