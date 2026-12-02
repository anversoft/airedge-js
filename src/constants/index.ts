/**
 * Topic MQTT standard utilizzati dal protocollo AirEdge v1.
 */
export const mqtt_topics = {
  get_device_configuration: 'RetriveConfiguration',
  set_device_configuration: 'SetConfiguration',
  receive_device_configuration: 'Configuration',
  get_schedulers: 'RetriveScadenze',
  receive_schedulers: 'SendScadenze',
  set_scheduler: 'SetScadenza',
  reset_schedulers: 'ResetScadenze',
  write_file: 'WriteFile',
  read_file: 'ReadFile',
  get_data: 'RetriveData',
  receive_data: 'DataPLC',
  write_plc: 'WritePLC',
}
