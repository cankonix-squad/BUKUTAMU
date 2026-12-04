package api

import (
	"net/http"
	"regexp"

	"github.com/dsdabm-bandung/buku-tamu/backend/internal/wilayah"
)

var kodeInduk = regexp.MustCompile(`^(\d{2}(\.\d{2}(\.\d{2})?)?)?$`)

// listWilayah: ?induk=32.73 memberi kecamatan di Kota Bandung; tanpa induk memberi provinsi.
// ?tingkat=lahir memberi saran tempat lahir (nama kabupaten/kota).
func (s *Server) listWilayah(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, max-age=86400")
	if r.URL.Query().Get("tingkat") == "lahir" {
		writeJSON(w, 200, wilayah.TempatLahir())
		return
	}
	induk := r.URL.Query().Get("induk")
	if !kodeInduk.MatchString(induk) {
		writeErr(w, 400, "kode wilayah tidak valid")
		return
	}
	ws := wilayah.Anak(induk)
	if ws == nil {
		ws = []wilayah.Wilayah{}
	}
	writeJSON(w, 200, ws)
}
