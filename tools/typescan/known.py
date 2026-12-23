"""What the C types do not say. A type is written "arguments:result" with one
letter per wasm value (i = i32, l = i64, f, d), so void f(int, double) is id:v."""
# Functions that connect the callback they are given: (function, argument) -> signal, class
VIA = {('gegl_buffer_signal_connect', 2): ('changed', 'GeglBuffer'), ('create_query_box', 4): ('response', 'GtkDialog'), ('gimp_int_combo_box_connect', 2): ('changed', 'GtkComboBox'),
  ('gimp_editor_add_button', 4): ('clicked', 'GtkButton'), ('gimp_editor_add_button', 5): ('extended-clicked', 'GimpButton'), ('connect_notify', 2): ('notify', 'GObject'),
  ('gimp_paint_options_gui_scale_with_buttons', 11): ('clicked', 'GtkButton'), ('gimp_container_tree_view_connect_name_edited', 1): ('edited', 'GtkCellRendererText'),
  ('gimp_settings_box_menu_item_add', 2): ('activate', 'GtkMenuItem'), ('gimp_rectangle_options_connect', 2): ('clicked', 'GtkButton'), ('g_cancellable_connect', 1): ('cancelled', 'GCancellable'),
  ('gimp_int_radio_group_new', 2): ('toggled', 'GtkToggleButton'), ('gimp_enum_icon_box_new_with_range', 5): ('toggled', 'GtkToggleButton'), ('gimp_enum_radio_box_new_with_range', 3): ('toggled', 'GtkToggleButton'),
  ('gimp_enum_radio_box_new', 1): ('toggled', 'GtkToggleButton'), ('gimp_enum_radio_frame_new', 2): ('toggled', 'GtkToggleButton'), ('gimp_enum_radio_frame_new_with_range', 4): ('toggled', 'GtkToggleButton'),
  ('gimp_enum_icon_box_new', 3): ('toggled', 'GtkToggleButton'), ('gimp_editor_add_icon_box', 3): ('toggled', 'GtkToggleButton'), ('toolbutton_new', 4): ('clicked', 'GtkToolButton'),
  ('g_object_connect_property', 2): ('notify', 'GObject')}
# Callbacks whose signal is only known at run time, or whose caller is no signal, looked up by hand
T = {}
def _(e, names):
    for n in names.split(): T[n] = e
_('iii:v', 'gegl_eval_manager_change_notification gimp_device_status_notify_info gimp_data_factory_path_notify gimp_operation_config_node_notify gimp_operation_config_config_notify on_source_notify on_target_notify '
  'g_application_notify_busy_binding g_property_action_notify g_settings_binding_property_changed g_settings_binding_key_changed g_settings_binding_writable_changed g_settings_action_changed g_settings_action_enabled_changed '
  'gimp_container_popup_context_changed gimp_container_view_context_changed gimp_data_editor_data_changed gimp_pdb_dialog_context_changed gimp_gradient_box_reverse_notify gimp_gradient_box_blend_notify '
  'gimp_config_connect_notify gimp_config_connect_full_notify gimp_procedure_dialog_set_sensitive_if_in_cb cb_proxy_pre_activate cb_proxy_post_activate rgba_modified color_modified font_modified gimp_dock_window_image_flush '
  'gimp_device_status_view_clicked quit_close_all_dialog_container_changed color_area_color_changed_callback '
  'gimp_pickable_popup_activate gimp_item_select_activate gimp_image_select_activate update_preview:lighting-ui.c value_changed:gsettings-tool.c brush_preview_clicked pattern_preview_clicked gradient_preview_clicked image_preview_clicked gimp_thumb_box_thumbnail_clicked')
_('ii:v', 'gimp_number_pair_entry_changed gimp_container_entry_changed entry_changed query_box_cancel_callback gimp_layer_tree_view_mask_callback action_widget_activated menu_item_activated gimp_row_name_changed g_object_notify '
  'gimp_container_view_name_changed gimp_item_tree_view_items_changed gimp_item_tree_view_lock_changed gimp_menu_toggle_action_toggled gimp_row_filter_active_changed gimp_viewable_dialog_name_changed gimp_align_options_reference_removed '
  'int_modified uint_modified float_modified double_modified intern_string_modified string_modified bool_modified enum_modified flags_modified unichar_modified strv_modified '
  'dlg_selector_new_callback dlg_selector_edit_callback dlg_selector_copy_callback dlg_selector_delete_callback gimp_color_area_destroy_transform gimp_preview_area_destroy_transform')
_('iiii:v', 'cb_proxy_connect_proxy cb_proxy_disconnect_proxy'); _('iii:i', 'track_monitor_configure_event'); _('i:i', 'gimp_display_shell_close_time_changed gui_pdb_dialog_present check_completion_callback')
_('iiii:v', 'gimp_color_dialog_colormap_clicked list_row_activated_cb _TIFFFax3fillruns'); _('iddi:v', 'long_press_cb long_pressed_cb gimp_row_label_long_pressed scrolled_window_long_press_cb'); _('iiddi:v', 'pressed_cb feat_pressed')
_('iii:i', 'file_save_other_dialog_activated emit_activate_link'); _('ii:i', 'more_button_clicked gimp_device_info_compare'); _('ii:v', 'gtk_button_clicked_cb gimp_standard_help_func gimp_color_dialog_help_func')
_('i:i', 'gimp_font_factory_get_standard accel_map_parse_accel_path get_rectangle_factory get_circle_factory get_polygon_factory'); _(':i', 'gimp_async_get_n_running'); _(':l', 'gimp_temp_buf_get_total_memsize')
_('iiiii:i', 'welcome_dialog_open_image_dialog_accelerator welcome_dialog_new_image_accelerator welcome_dialog_open_image_accelerator')
# row_activated() is for a list box in one file and for tree views in the others
T.update({'row_activated:gtkemojicompletion.c': 'iii:v', **{f'row_activated:{f}.c': 'iiii:v' for f in ('actions', 'css-node-tree', 'prop-list', 'resource-list')}})
MONITOR = 'gimp_widget_track_monitor'   # void (widget, data)
# Signal names that several classes use, for an instance of unknown class
USUAL = {'clicked': 'ii:v', 'activate': 'ii:v', 'value-changed': 'ii:v', 'color-changed': 'ii:v', 'bounds-changed': 'iiii:v', 'flush': 'iii:v', 'cancel': 'ii:v', 'changed': 'ii:v', 'invalidated': 'iii:v', 'size-changed': 'ii:v'}
# g_signal_newv() takes the argument types from an array
NEWV = {'row-deleted': ('ii', 'v'), 'row-inserted': ('iii', 'v'), 'rows-reordered': ('iiii', 'v')}
# Function pointers among variable arguments, by the function that takes them
VARIADIC = {'gimp_menu_factory_manager_register': 'ii:v'}
# Functions that only use the address as a tag
TAGS = 'g_task_set_source_tag g_async_result_is_tagged g_task_report_new_error g_task_report_error'.split()
# babl_conversion_new (from, to, "linear", function, ...)
BABL = {'linear': 'iiiii:v', 'plane': 'iiiiiii:v', 'planar': 'iiiiiiiii:v'}
# Pointers that are kept under another type and cast back before the call
CAST_BACK = {
  'GSourceFunc': 'g_source_set_callback() and GSourceFuncs: every dispatch function casts to the type of its source',
  'GSourceOnceFunc': 'g_timeout_dispatch(), g_idle_dispatch() with one_shot', 'GChildWatchFunc': 'g_child_watch_dispatch()', 'GUnixFDSourceFunc': 'g_unix_fd_source_dispatch()', 'GIOFunc': 'g_io_unix_dispatch()',
  'GCancellableSourceFunc': 'cancellable_source_dispatch()', 'GPollableSourceFunc': 'pollable_source_dispatch()', 'GSocketSourceFunc': 'socket_source_dispatch()', 'MemoryMonitorCallbackFunc': 'event_dispatch()',
  'GClosureMarshal': 'closure_invoke_notifiers() only compares it', 'GFunc in _gtk_cell_area_set_cell_data_func_with_proxy': 'comes back as GtkCellLayoutDataFunc', 'GtkCellLayoutDataFunc': 'the same pointer'}
