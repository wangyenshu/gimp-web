/* Just enough of AppStream for GIMP to compile. Nothing is ever parsed: there
 * are no third-party extensions and no update checks in the web build. */
#ifndef GW_APPSTREAM_H
#define GW_APPSTREAM_H
#include <gio/gio.h>
G_BEGIN_DECLS
#define AS_CHECK_VERSION(a,b,c) ((a) < 1 || ((a) == 1 && (b) == 0))
typedef GObject AsComponent; typedef GObject AsComponentBox; typedef GObject AsImage; typedef GObject AsMetadata;
typedef GObject AsRelation; typedef GObject AsRelease; typedef GObject AsReleaseList; typedef GObject AsScreenshot;
typedef enum { AS_COMPONENT_KIND_UNKNOWN, AS_COMPONENT_KIND_ADDON } AsComponentKind;
typedef enum { AS_FORMAT_KIND_UNKNOWN, AS_FORMAT_KIND_XML } AsFormatKind;
typedef enum { AS_RELATION_ITEM_KIND_UNKNOWN, AS_RELATION_ITEM_KIND_ID } AsRelationItemKind;
typedef enum { AS_SCREENSHOT_KIND_UNKNOWN, AS_SCREENSHOT_KIND_DEFAULT } AsScreenshotKind;
#define AS_COMPONENT(o) ((AsComponent *) (o))
#define AS_RELEASE(o) ((AsRelease *) (o))
AsMetadata *as_metadata_new (void);
gboolean as_metadata_parse_file (AsMetadata *, GFile *, AsFormatKind, GError **);
gboolean as_metadata_parse_bytes (AsMetadata *, GBytes *, AsFormatKind, GError **);
AsComponent *as_metadata_get_component (AsMetadata *);
AsComponentBox *as_metadata_get_components (AsMetadata *);
guint as_component_box_len (AsComponentBox *);
gboolean as_component_box_is_empty (AsComponentBox *);
AsComponent *as_component_box_index (AsComponentBox *, guint);
const char *as_component_get_id (AsComponent *);
AsComponentKind as_component_get_kind (AsComponent *);
const char *as_component_kind_to_string (AsComponentKind);
const char *as_component_get_name (AsComponent *);
const char *as_component_get_summary (AsComponent *);
const char *as_component_get_description (AsComponent *);
GPtrArray *as_component_get_extends (AsComponent *);
GPtrArray *as_component_get_requires (AsComponent *);
GPtrArray *as_component_get_screenshots_all (AsComponent *);
GHashTable *as_component_get_custom (AsComponent *);
AsReleaseList *as_component_get_releases_plain (AsComponent *);
guint as_release_list_len (AsReleaseList *);
gboolean as_release_list_is_empty (AsReleaseList *);
AsRelease *as_release_list_index (AsReleaseList *, guint);
const char *as_release_get_version (AsRelease *);
AsRelationItemKind as_relation_get_item_kind (AsRelation *);
const char *as_relation_item_kind_to_string (AsRelationItemKind);
const char *as_relation_get_value_str (AsRelation *);
gboolean as_relation_version_compare (AsRelation *, const char *, GError **);
AsScreenshotKind as_screenshot_get_kind (AsScreenshot *);
const char *as_screenshot_get_caption (AsScreenshot *);
AsImage *as_screenshot_get_image (AsScreenshot *, guint, guint, guint);
const char *as_image_get_url (AsImage *);
G_END_DECLS
#endif
