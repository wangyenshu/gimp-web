#include <gio/gio.h>
#include "appstream.h"
AsMetadata *as_metadata_new (void) { return g_object_new (G_TYPE_OBJECT, NULL); }
gboolean as_metadata_parse_file (AsMetadata *m, GFile *f, AsFormatKind k, GError **e) { g_set_error_literal (e, G_IO_ERROR, G_IO_ERROR_NOT_SUPPORTED, "Extensions are not supported in the web build"); return FALSE; }
AsComponent *as_metadata_get_component (AsMetadata *m) { return NULL; }
AsComponentBox *as_metadata_get_components (AsMetadata *m) { return NULL; }
guint as_component_box_len (AsComponentBox *b) { return 0; }
gboolean as_component_box_is_empty (AsComponentBox *b) { return TRUE; }
AsComponent *as_component_box_index (AsComponentBox *b, guint i) { return NULL; }
const char *as_component_get_id (AsComponent *c) { return NULL; }
AsComponentKind as_component_get_kind (AsComponent *c) { return AS_COMPONENT_KIND_UNKNOWN; }
const char *as_component_kind_to_string (AsComponentKind k) { return "unknown"; }
const char *as_component_get_name (AsComponent *c) { return NULL; }
const char *as_component_get_summary (AsComponent *c) { return NULL; }
const char *as_component_get_description (AsComponent *c) { return NULL; }
GPtrArray *as_component_get_extends (AsComponent *c) { return NULL; }
GPtrArray *as_component_get_requires (AsComponent *c) { return NULL; }
GPtrArray *as_component_get_screenshots_all (AsComponent *c) { return NULL; }
GHashTable *as_component_get_custom (AsComponent *c) { return NULL; }
AsReleaseList *as_component_get_releases_plain (AsComponent *c) { return NULL; }
guint as_release_list_len (AsReleaseList *l) { return 0; }
gboolean as_release_list_is_empty (AsReleaseList *l) { return TRUE; }
AsRelease *as_release_list_index (AsReleaseList *l, guint i) { return NULL; }
const char *as_release_get_version (AsRelease *r) { return NULL; }
AsRelationItemKind as_relation_get_item_kind (AsRelation *r) { return AS_RELATION_ITEM_KIND_UNKNOWN; }
const char *as_relation_item_kind_to_string (AsRelationItemKind k) { return "unknown"; }
const char *as_relation_get_value_str (AsRelation *r) { return NULL; }
gboolean as_relation_version_compare (AsRelation *r, const char *v, GError **e) { return FALSE; }
AsScreenshotKind as_screenshot_get_kind (AsScreenshot *s) { return AS_SCREENSHOT_KIND_UNKNOWN; }
const char *as_screenshot_get_caption (AsScreenshot *s) { return NULL; }
AsImage *as_screenshot_get_image (AsScreenshot *s, guint w, guint h, guint scale) { return NULL; }
const char *as_image_get_url (AsImage *i) { return NULL; }
gboolean as_metadata_parse_bytes (AsMetadata *m, GBytes *b, AsFormatKind k, GError **e) { return as_metadata_parse_file (m, NULL, k, e); }
