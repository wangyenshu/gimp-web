#include <gtk/gtk.h>
static void clicked(GtkButton*b,gpointer l){ static int n; char t[64]; g_snprintf(t,64,"clicked %d",++n); gtk_label_set_text(GTK_LABEL(l),t); g_print("%s\n",t);}
static void dlg(GtkButton*b,gpointer w){ GtkWidget*d=gtk_message_dialog_new(GTK_WINDOW(w),GTK_DIALOG_MODAL,GTK_MESSAGE_QUESTION,GTK_BUTTONS_YES_NO,"Nested main loop?"); int r=gtk_dialog_run(GTK_DIALOG(d)); g_print("dialog %d\n",r); gtk_widget_destroy(d);}
static gboolean draw(GtkWidget*w,cairo_t*c,gpointer d){ int W=gtk_widget_get_allocated_width(w); cairo_set_source_rgb(c,.9,.3,.2); cairo_arc(c,W/2,60,50,0,6.29); cairo_fill(c); return FALSE;}
int main(int argc,char**argv){
  gtk_init(&argc,&argv);
  GtkWidget*w=gtk_window_new(GTK_WINDOW_TOPLEVEL); gtk_window_set_title(GTK_WINDOW(w),"GTK on wasm"); gtk_window_set_default_size(GTK_WINDOW(w),420,360);
  GtkWidget*v=gtk_box_new(GTK_ORIENTATION_VERTICAL,6); gtk_container_add(GTK_CONTAINER(w),v);
  GtkWidget*l=gtk_label_new("Hello, wasm — ünïcödé ✓"),*b=gtk_button_new_with_mnemonic("_Click me"),*b2=gtk_button_new_with_label("Dialog"),*e=gtk_entry_new(),*da=gtk_drawing_area_new(),*c=gtk_combo_box_text_new();
  gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(c),"First"); gtk_combo_box_text_append_text(GTK_COMBO_BOX_TEXT(c),"Second"); gtk_combo_box_set_active(GTK_COMBO_BOX(c),0);
  gtk_widget_set_size_request(da,120,120); g_signal_connect(da,"draw",G_CALLBACK(draw),0);
  g_signal_connect(b,"clicked",G_CALLBACK(clicked),l); g_signal_connect(b2,"clicked",G_CALLBACK(dlg),w); g_signal_connect(w,"destroy",G_CALLBACK(gtk_main_quit),0);
  GtkWidget*ws[]={l,b,b2,e,c,gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL,0,100,1),da}; for(int i=0;i<7;i++) gtk_box_pack_start(GTK_BOX(v),ws[i],FALSE,FALSE,0);
  gtk_widget_show_all(w); gtk_main(); g_print("bye\n"); return 0; }
