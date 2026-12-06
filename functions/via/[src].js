/* /via/:src -> /?ref=:src (302)
   Using a Pages Function guarantees safe URL encoding and avoids known _redirects
   query-placeholder quirks on direct uploads. */

export function onRequestGet({ params, request }) {
  const url = new URL('/', request.url);
  if (params.src) {
    url.searchParams.set('ref', params.src);
  }
  return Response.redirect(url.toString(), 302);
}
